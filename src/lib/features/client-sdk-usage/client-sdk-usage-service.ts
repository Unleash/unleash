import type { Request } from 'express';
import type { IFlagResolver, IUnleashConfig } from '../../types/index.js';
import type { ApiUser } from '../../types/api-user.js';
import { ALL, isAllProjects } from '../../types/models/api-token.js';
import { isValidApplicationName } from '../../util/application-name.js';
import { parseStrictSemVer } from '../../util/semver.js';
import type { ClientSdkUsage } from './client-sdk-usage-store.js';

const NONE = 'none';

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

export class ClientSdkUsageService {
    private flagResolver: IFlagResolver;

    constructor({ flagResolver }: Pick<IUnleashConfig, 'flagResolver'>) {
        this.flagResolver = flagResolver;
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
}
