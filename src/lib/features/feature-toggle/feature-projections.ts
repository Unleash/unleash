import semver from 'semver';
import type { IFlagResolver } from '../../types/experimental.js';
import { parseProjections } from '../../util/parse-projections.js';
import version from '../../util/version.js';

export const featureProjectionsForVersion = (serverVersion: string) => ({
    collaborators: {
        default: semver.major(serverVersion) < 9,
        description:
            'Users who changed this feature. Excluding collaborators skips the event history aggregation.',
    },
});

export const featureProjections = featureProjectionsForVersion(version);

export const includeCollaborators = (
    projections: unknown,
    userAgent: string | undefined,
    flags: Pick<IFlagResolver, 'isEnabled'>,
    definitions = featureProjections,
) => {
    if (projections !== undefined) {
        return parseProjections(projections, definitions).includes(
            'collaborators',
        );
    }

    return (
        definitions.collaborators.default &&
        !flags.isEnabled('skipCollaborators', { userAgent })
    );
};
