import semver from 'semver';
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
    definitions = featureProjections,
) => parseProjections(projections, definitions).includes('collaborators');
