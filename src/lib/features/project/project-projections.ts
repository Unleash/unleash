import { parseProjections } from '../../util/parse-projections.js';

const definitions = (enabled: boolean) => ({
    settings: { default: enabled, description: 'Project mode (mode).' },
    favorites: {
        default: enabled,
        description:
            'Whether the current user marked the project as a favorite (favorite).',
    },
    health: {
        default: enabled,
        description: 'Project health and technicalDebt.',
    },
    features: {
        default: enabled,
        description: 'Active flag count (featureCount).',
    },
    members: {
        default: enabled,
        description: 'Project member count (memberCount).',
    },
    owners: { default: enabled, description: 'Project owners.' },
    onboarding: { default: enabled, description: 'Project onboardingStatus.' },
    cleanup: {
        default: enabled,
        description: 'Completed flag count (cleanupCount).',
    },
    usage: {
        default: enabled,
        description: 'Latest reported flag usage (lastReportedFlagUsage).',
    },
    activity: {
        default: enabled,
        description: 'Latest flag change (lastUpdatedAt).',
    },
});

export const projectProjections = definitions(true);
const coreProjections = definitions(false);

export const parseProjectProjections = (value: unknown, core = false) =>
    parseProjections(value, core ? coreProjections : projectProjections);

export type ProjectProjections = ReturnType<typeof parseProjectProjections>;
