import clientSpec from '@unleash/client-specification/capabilities.json' with {
    type: 'json',
};
import semver, { type SemVer } from 'semver';
import { parseStrictSemVer } from '../../util/semver.js';
import type { ClientSdkUsage } from './client-sdk-usage-store.js';
import type { FlagCapability } from './flag-capabilities.js';

type SpecVersions = Pick<ClientSdkUsage, 'specVersion' | 'edgeSpecVersion'>;

export type AffectedApplication<Application extends SpecVersions> =
    Application & {
        missing: FlagCapability[];
    };

export type SdkCompatibility<Application extends SpecVersions> = {
    affected: AffectedApplication<Application>[];
    unknown: Application[];
};

type Requirement = {
    capability: FlagCapability;
    sinceVersion: SemVer;
};

// The server inlines segment constraints for SDKs below this capability.
const COMPATIBLE_WITH_ALL_SDK_VERSIONS: FlagCapability[] = ['segments'];

const getSinceVersion = (capability: FlagCapability): SemVer | null => {
    const entry: { since?: string } | undefined = clientSpec.capabilities.find(
        (candidate) => candidate.name === capability,
    );
    return entry?.since ? parseStrictSemVer(entry.since) : null;
};

const effectiveSpecVersion = ({
    specVersion,
    edgeSpecVersion,
}: SpecVersions): SemVer | null => {
    const sdk = parseStrictSemVer(specVersion);
    if (edgeSpecVersion === 'direct') return sdk;
    const edge = parseStrictSemVer(edgeSpecVersion);
    if (!sdk || !edge) return null;
    return semver.lt(edge, sdk) ? edge : sdk;
};

export const checkSdkCompatibility = <Application extends SpecVersions>(
    flagCapabilities: FlagCapability[],
    applications: Application[],
): SdkCompatibility<Application> => {
    const required = flagCapabilities
        .filter(
            (capability) =>
                !COMPATIBLE_WITH_ALL_SDK_VERSIONS.includes(capability),
        )
        .map((capability) => ({
            capability,
            sinceVersion: getSinceVersion(capability),
        }))
        .filter(
            (requirement): requirement is Requirement =>
                requirement.sinceVersion !== null,
        );
    const result: SdkCompatibility<Application> = { affected: [], unknown: [] };
    if (required.length === 0) return result;

    for (const application of applications) {
        const version = effectiveSpecVersion(application);
        if (!version) {
            result.unknown.push(application);
            continue;
        }
        const missing = required
            .filter(({ sinceVersion }) => semver.lt(version, sinceVersion))
            .map(({ capability }) => capability);
        if (missing.length > 0) {
            result.affected.push({ ...application, missing });
        }
    }
    return result;
};
