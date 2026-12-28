import { subDays } from 'date-fns';
import type { Request } from 'express';
import type { IAuthRequest } from '../../routes/unleash-types.js';
import type {
    IFlagResolver,
    IUnleashConfig,
    IUnleashStores,
} from '../../types/index.js';
import { ApiUser } from '../../types/api-user.js';
import { ALL, isAllProjects } from '../../types/models/api-token.js';
import { isValidApplicationName } from '../../util/application-name.js';
import { createCounter, createGauge } from '../../util/metrics/index.js';
import { parseStrictSemVer } from '../../util/semver.js';
import {
    type ClientSdkUsage,
    type IClientSdkUsageStore,
    scopeKeyOf,
} from './client-sdk-usage-store.js';

const NONE = 'none';
const OTHER = 'other';
const RETENTION_DAYS = 30;
const MAX_BUFFERED_KEYS = 1000;
const MAX_HEADER_APP_NAMES_PER_SCOPE = 100;

const maxAppNamesPerScopeGauge = createGauge({
    name: 'client_sdk_usage_max_app_names_per_scope',
    help: 'Most app names stored for one environment and token projects, among the scopes of the last flush with header app names',
});

const droppedKeysCounter = createCounter({
    name: 'client_sdk_usage_keys_dropped_total',
    help: 'Client SDK usage keys dropped because the buffer was full',
});

type BufferedUsage = {
    usage: ClientSdkUsage;
    appNameFromToken: boolean;
};

const valueOrInvalid = (value: string) =>
    isValidApplicationName(value) ? value : 'invalid';

const parseSdk = (header: string | undefined) => {
    if (!header) return { sdkName: NONE, sdkVersion: NONE };
    const separator = header.indexOf(':');
    if (separator === -1)
        return { sdkName: valueOrInvalid(header), sdkVersion: NONE };
    return {
        sdkName: valueOrInvalid(header.slice(0, separator)),
        sdkVersion: valueOrInvalid(header.slice(separator + 1)),
    };
};

const parseSpecVersion = (header: string | undefined) => {
    if (!header) return NONE;
    return parseStrictSemVer(header) ? header : 'invalid';
};

const isEdgeRequest = (req: Request): boolean =>
    req.header('user-agent')?.startsWith('unleash-edge') ?? false;

const keyOf = ({ lastSeen, ...key }: ClientSdkUsage) => JSON.stringify(key);

export class ClientSdkUsageService {
    private clientSdkUsageStore: IClientSdkUsageStore;

    private flagResolver: IFlagResolver;

    private buffer = new Map<string, BufferedUsage>();

    constructor(
        { clientSdkUsageStore }: Pick<IUnleashStores, 'clientSdkUsageStore'>,
        { flagResolver }: Pick<IUnleashConfig, 'flagResolver'>,
    ) {
        this.clientSdkUsageStore = clientSdkUsageStore;
        this.flagResolver = flagResolver;
    }

    record(req: IAuthRequest, now = new Date()): void {
        const token = req.user instanceof ApiUser ? req.user : undefined;
        if (!token || token.environment === ALL || isEdgeRequest(req)) return;
        const usage = this.extractClientSdkUsage(req, token, now);
        const key = keyOf(usage);
        if (!this.buffer.has(key) && this.buffer.size >= MAX_BUFFERED_KEYS) {
            droppedKeysCounter.inc();
            return;
        }
        this.buffer.set(key, {
            usage,
            appNameFromToken:
                Boolean(token.appName) ||
                Boolean(this.buffer.get(key)?.appNameFromToken),
        });
    }

    async flush(): Promise<void> {
        if (this.buffer.size === 0) return;
        const buffered = [...this.buffer.values()];
        this.buffer = new Map();
        await this.clientSdkUsageStore.upsert(
            await this.capHeaderAppNames(buffered),
        );
    }

    async removeOld(now = new Date()): Promise<void> {
        await this.clientSdkUsageStore.deleteNotSeenSince(
            subDays(now, RETENTION_DAYS),
        );
    }

    extractClientSdkUsage(
        req: Request,
        token: ApiUser,
        now = new Date(),
    ): ClientSdkUsage {
        const { sdkName, sdkVersion } = parseSdk(req.header('unleash-sdk'));

        return {
            environment: token.environment,
            tokenProjects: isAllProjects(token.projects)
                ? [ALL]
                : [...token.projects].sort(),
            appName: this.getAppName(req, token),
            sdkName,
            sdkVersion,
            specVersion: parseSpecVersion(req.header('unleash-client-spec')),
            edgeSpecVersion: 'direct',
            lastSeen: now,
        };
    }

    private getAppName(req: Request, token: ApiUser): string {
        const name =
            token.appName ||
            (this.flagResolver.isEnabled('recordClientSdkUsageAppNameHeader')
                ? req.header('x-unleash-appname') ||
                  req.header('unleash-appname')
                : undefined);
        return name ? valueOrInvalid(name) : NONE;
    }

    private async capHeaderAppNames(
        buffered: BufferedUsage[],
    ): Promise<ClientSdkUsage[]> {
        const usage: ClientSdkUsage[] = [];
        const headerUsageByScope = new Map<string, ClientSdkUsage[]>();
        for (const entry of buffered) {
            if (entry.appNameFromToken) {
                usage.push(entry.usage);
                continue;
            }
            const scopeKey = scopeKeyOf(entry.usage);
            const scopeUsage = headerUsageByScope.get(scopeKey) ?? [];
            scopeUsage.push(entry.usage);
            headerUsageByScope.set(scopeKey, scopeUsage);
        }

        const storedAppNames =
            await this.clientSdkUsageStore.getAppNamesByScope(
                [...headerUsageByScope.values()].map(
                    (scopeUsage) => scopeUsage[0],
                ),
            );
        let mostStoredAppNames = 0;
        for (const [scopeKey, scopeUsage] of headerUsageByScope) {
            const allowedAppNames = new Set(storedAppNames.get(scopeKey));
            allowedAppNames.delete(OTHER);
            mostStoredAppNames = Math.max(
                mostStoredAppNames,
                allowedAppNames.size,
            );
            for (const entry of scopeUsage) {
                if (
                    !allowedAppNames.has(entry.appName) &&
                    allowedAppNames.size < MAX_HEADER_APP_NAMES_PER_SCOPE
                ) {
                    allowedAppNames.add(entry.appName);
                }
                usage.push(
                    allowedAppNames.has(entry.appName)
                        ? entry
                        : { ...entry, appName: OTHER },
                );
            }
        }
        if (headerUsageByScope.size > 0) {
            maxAppNamesPerScopeGauge.set(mostStoredAppNames);
        }
        return usage;
    }
}
