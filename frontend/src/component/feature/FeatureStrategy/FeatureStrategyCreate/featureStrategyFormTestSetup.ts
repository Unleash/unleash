import { act } from '@testing-library/react';
import { delay, HttpResponse, http } from 'msw';
import { testServerRoute, testServerSetup } from 'utils/testServer';

const server = testServerSetup();

const serveProjectOverview = ({
    defaultStickiness,
    slow,
}: {
    defaultStickiness: string;
    slow: boolean;
}) => {
    let markServed: () => void;
    const served = new Promise<void>((resolve) => {
        markServed = resolve;
    });
    server.use(
        http.get('/api/admin/projects/default/overview', async () => {
            if (slow) {
                await delay();
            }
            markServed();
            return HttpResponse.json({
                environments: [
                    {
                        environment: 'development',
                        enabled: true,
                        type: 'development',
                    },
                ],
                defaultStickiness,
                name: 'default',
            });
        }),
    );
    return served;
};

export const setupProjectEndpoint = ({
    defaultStickiness = 'default',
    slow = false,
}: {
    defaultStickiness?: string;
    slow?: boolean;
} = {}) => {
    testServerRoute(server, '/api/admin/projects/default', {
        environments: [
            {
                name: 'development',
                enabled: true,
                type: 'development',
            },
        ],
    });
    serveProjectOverview({ defaultStickiness, slow });
};

export const changeProjectSettingsInBackground = async () => {
    const served = serveProjectOverview({
        defaultStickiness: 'userId',
        slow: false,
    });
    window.dispatchEvent(new Event('online'));
    await act(() => served);
};

export const setupSegmentsEndpoint = () => {
    testServerRoute(server, '/api/admin/segments', {
        segments: [
            {
                id: 1,
                name: 'test',
                constraints: [],
            },
        ],
    });
};

export const setupStrategyEndpoint = () => {
    testServerRoute(server, '/api/admin/strategies/flexibleRollout', {
        displayName: 'Gradual rollout',
        name: 'flexibleRollout',
        parameters: [
            {
                name: 'rollout',
            },
            {
                name: 'stickiness',
            },
            {
                name: 'groupId',
            },
        ],
    });
    testServerRoute(server, '/api/admin/strategies/default', {
        displayName: 'Standard',
        name: 'default',
        description:
            'The standard strategy is strictly on / off for your entire userbase.',
        parameters: [],
    });
};

export const setupFeaturesEndpoint = (
    featureName: string,
    variantName = 'Blue',
    {
        rollout = '50',
        description = '',
        payloadSchema,
    }: {
        rollout?: string;
        description?: string;
        payloadSchema?: Record<string, unknown>;
    } = {},
) => {
    testServerRoute(
        server,
        `/api/admin/projects/default/features/${featureName}`,
        {
            environments: [
                {
                    name: 'development',
                    type: 'development',
                    strategies: [
                        {
                            id: '1',
                            constraints: [],
                            parameters: {
                                groupId: featureName,
                                rollout,
                                stickiness: 'default',
                            },
                            name: 'flexibleRollout',
                            variants: [
                                {
                                    name: variantName,
                                    weight: 1000,
                                    weightType: 'variable',
                                    stickiness: 'default',
                                },
                            ],
                        },
                    ],
                },
            ],
            name: featureName,
            description,
            project: 'default',
            payloadSchema,
        },
    );
};

export const setupFeaturesEndpointWithMilestoneStrategy = (
    featureName: string,
    rollout = '50',
) => {
    testServerRoute(
        server,
        `/api/admin/projects/default/features/${featureName}`,
        {
            environments: [
                {
                    name: 'development',
                    type: 'development',
                    strategies: [],
                    releasePlans: [
                        {
                            id: 'plan-1',
                            milestones: [
                                {
                                    id: 'milestone-1',
                                    strategies: [
                                        {
                                            id: '1',
                                            milestoneId: 'milestone-1',
                                            constraints: [],
                                            parameters: {
                                                groupId: featureName,
                                                rollout,
                                                stickiness: 'default',
                                            },
                                            name: 'flexibleRollout',
                                            variants: [],
                                        },
                                    ],
                                },
                            ],
                        },
                    ],
                },
            ],
            name: featureName,
            project: 'default',
        },
    );
};

export const setupFeaturesEndpointWithBrokenStrategy = (
    featureName: string,
) => {
    testServerRoute(
        server,
        `/api/admin/projects/default/features/${featureName}`,
        {
            environments: [
                {
                    name: 'development',
                    type: 'development',
                    strategies: [
                        {
                            id: '1',
                            constraints: [],
                            parameters: {
                                rollout: '66',
                            },
                            name: 'flexibleRollout',
                            variants: [],
                            segments: [],
                            sortOrder: 1,
                            title: 'broken strategy',
                            disabled: false,
                        },
                    ],
                },
            ],
            name: featureName,
            project: 'default',
        },
    );
};

export const setupFeaturesEndpointWithDefaultStrategy = (
    featureName: string,
) => {
    testServerRoute(
        server,
        `/api/admin/projects/default/features/${featureName}`,
        {
            environments: [
                {
                    name: 'development',
                    type: 'development',
                    strategies: [
                        {
                            id: '1',
                            constraints: [],
                            parameters: {},
                            name: 'default',
                            variants: [],
                            segments: [],
                            sortOrder: 1,
                            disabled: false,
                        },
                    ],
                },
            ],
            name: featureName,
            project: 'default',
        },
    );
};

export const setupValidateVariantPayloadsEndpoint = (
    featureName: string,
    nonMatchingPayloads: {
        variantName: string;
        value: string;
        error: string;
    }[],
) =>
    testServerRoute(
        server,
        `/api/admin/projects/default/features/${featureName}/payload-schema/validate-payloads`,
        { nonMatchingPayloads },
        'post',
    );

export const setupUiConfigEndpoint = (
    flagOverrides: Record<string, boolean> = {},
) => {
    testServerRoute(server, '/api/admin/ui-config', {
        versionInfo: {
            current: {
                enterprise: '5.7.0-main',
            },
        },
        environment: 'enterprise',
        flags: flagOverrides,
        resourceLimits: {
            featureEnvironmentStrategies: 2,
        },
        unleashUrl: 'example.com',
    });
};

export const setupContextEndpoint = (projects?: string[]) => {
    testServerRoute(server, '/api/admin/context', [
        {
            name: 'appName',
        },
    ]);

    for (const project of projects ?? []) {
        testServerRoute(server, `/api/admin/projects/${project}/context`, [
            {
                name: 'appName2',
            },
        ]);
    }
};
