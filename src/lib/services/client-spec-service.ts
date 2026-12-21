import type { IUnleashConfig } from '../types/option.js';
import type { Request } from 'express';
import semver, { type SemVer } from 'semver';
import BadDataError from '../error/bad-data-error.js';
import { parseStrictSemVer } from '../util/semver.js';
import clientSpec from '@unleash/client-specification/capabilities.json' with {
    type: 'json',
};

export type ClientSpecFeature = 'segments' | 'deltaApi';

const since = (feature: ClientSpecFeature): SemVer | null => {
    const capability: { name: string; since?: string } | undefined =
        clientSpec.capabilities.find(
            (capability) => capability.name === feature,
        );
    return capability?.since ? parseStrictSemVer(capability.since) : null;
};

export class ClientSpecService {
    private readonly clientSpecHeader = 'Unleash-Client-Spec';

    private readonly clientSpecFeatures: Record<
        ClientSpecFeature,
        SemVer | null
    > = {
        segments: since('segments'),
        deltaApi: since('deltaApi'),
    };

    constructor(_config: Pick<IUnleashConfig, 'getLogger'>) {}

    requestSupportsSpec(request: Request, feature: ClientSpecFeature): boolean {
        return this.versionSupportsSpec(
            feature,
            request.header(this.clientSpecHeader),
        );
    }

    versionSupportsSpec(
        feature: ClientSpecFeature,
        version: string | undefined,
    ): boolean {
        if (!version) {
            return false;
        }

        const parsedVersion = parseStrictSemVer(version);

        if (!parsedVersion && !/^\d/.test(version)) {
            throw new BadDataError(
                `Invalid prefix in the ${this.clientSpecHeader} header: "${version}".`,
            );
        }

        if (!parsedVersion) {
            throw new BadDataError(
                `Invalid SemVer in the ${this.clientSpecHeader} header: "${version}".`,
            );
        }

        const required = this.clientSpecFeatures[feature];
        return required ? semver.gte(parsedVersion, required) : false;
    }
}
