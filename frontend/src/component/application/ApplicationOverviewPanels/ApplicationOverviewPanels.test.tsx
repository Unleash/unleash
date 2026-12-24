import { expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import type { ApiTokenSchema } from 'openapi';
import { ADMIN, READ_CLIENT_API_TOKEN } from '@server/types/permissions';
import { ApplicationOverviewPanels } from './ApplicationOverviewPanels.tsx';

// jsdom has no canvas to draw on
vi.mock('react-chartjs-2', () => ({ Bar: () => null }));

const server = testServerSetup();

const token = (
    tokenName: string,
    environment: string,
    projects: string[],
    extra: Partial<ApiTokenSchema> = {},
): ApiTokenSchema => ({
    tokenName,
    environment,
    type: 'backend',
    secret: `*:${environment}.${tokenName}`,
    projects,
    createdAt: '2026-11-17T10:00:00.000Z',
    seenAt: null,
    ...extra,
});

const activity = (name: string, instanceCount: number) => ({
    name,
    instanceCount,
    lastSeen: new Date().toISOString(),
    sdks: [],
    frontendSdks: [],
    backendSdks: [],
    issues: {
        missingFeatures: [] as string[],
        outdatedSdks: [] as string[],
    },
});

const setup = (tokens: ApiTokenSchema[], status = 200) => {
    testServerRoute(server, '/api/admin/ui-config', {
        resourceLimits: { apiTokens: 10 },
    });
    testServerRoute(server, '/api/admin/projects', { projects: [] });
    testServerRoute(server, '/api/admin/environments', {
        environments: [
            { name: 'production', enabled: true, sortOrder: 1 },
            { name: 'staging', enabled: true, sortOrder: 2 },
            { name: 'development', enabled: true, sortOrder: 3 },
            { name: 'retired', enabled: false, sortOrder: 4 },
        ],
    });
    testServerRoute(server, '/api/admin/client-metrics/applications/checkout', {
        evaluations: [
            {
                environment: 'production',
                timestamp: new Date().toISOString(),
                count: 500,
            },
        ],
    });
    testServerRoute(server, '/api/admin/metrics/applications/checkout/flags', {
        flags: [],
        total: 0,
        limit: 100,
        offset: 0,
    });
    testServerRoute(server, '/api/admin/api-tokens', { tokens: [] });
    testServerRoute(
        server,
        '/api/admin/api-tokens',
        { tokens },
        'get',
        status,
        {
            appName: 'IS:checkout',
        },
    );
};

const renderPanels = (
    overview: {
        environments: ReturnType<typeof activity>[];
        projects: string[];
    },
    permissions = [{ permission: ADMIN }],
) =>
    render(
        <Routes>
            <Route
                path='/applications/:name'
                element={
                    <ApplicationOverviewPanels
                        overview={{
                            ...overview,
                            issues: { missingStrategies: [] },
                        }}
                    />
                }
            />
        </Routes>,
        { route: '/applications/checkout', permissions },
    );

test('shows a row per environment and creates a token from one', async () => {
    setup([token('checkout-production', 'production', ['dx'])]);
    renderPanels({ environments: [activity('development', 3)], projects: [] });

    await screen.findByRole('link', { name: '1 token in Production' });
    within(screen.getByRole('row', { name: /^Production/ })).getByText('500');
    screen.getByRole('row', {
        name: /^Development Runs on a token that is not directly linked to this application\..+ 3 /,
    });
    screen.getByText(/1 of \d+ environments · 3 instances/);

    const create = await screen.findByRole('button', {
        name: 'Create token in Development',
    });
    await waitFor(() => expect(create).not.toHaveAttribute('aria-disabled'));
    await userEvent.click(create);

    // the panel opens with the environment filled in
    await screen.findByDisplayValue('checkout-development');
});

test('says the linked tokens are hidden without permission to read them', async () => {
    setup([token('checkout-production', 'production', ['dx'])]);
    renderPanels(
        { environments: [activity('production', 8)], projects: [] },
        [],
    );

    await screen.findByText(
        "Linked tokens are not shown: you don't have permission to read API tokens.",
    );
    await screen.findByText('None shown');
});

test('names the token type the viewer cannot read', async () => {
    setup([token('checkout-production', 'production', ['dx'])]);
    renderPanels({ environments: [], projects: [] }, [
        { permission: READ_CLIENT_API_TOKEN },
    ]);

    await screen.findByText(
        "Frontend tokens are not shown: you don't have permission to read them.",
    );
    await screen.findByRole('link', { name: '1 token in Production' });
});

test('when the linked tokens fail to load, still shows what the SDKs report', async () => {
    setup([], 500);
    renderPanels({ environments: [activity('production', 8)], projects: [] });

    await screen.findByText(/Could not load the API tokens/);
    await screen.findByRole('row', { name: /^Production 8/ });
});

test('lists what needs attention: expiring tokens and what the SDKs report', async () => {
    setup([
        token('checkout-production', 'production', ['dx'], {
            expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        }),
    ]);
    renderPanels({
        environments: [
            {
                ...activity('production', 8),
                issues: {
                    missingFeatures: [],
                    outdatedSdks: ['unleash-client-node:5.1.0'],
                },
            },
        ],
        projects: [],
    });

    expect(
        await screen.findByRole('link', {
            name: '1 token in Production expires within 1 day',
        }),
    ).toHaveAttribute('href', '/applications/checkout/tokens');
    screen.getByText(
        'Outdated SDK unleash-client-node:5.1.0 runs in Production',
    );
});

test('points out flags the linked tokens of an environment do not reach', async () => {
    setup([token('checkout-production', 'production', ['dx'])]);
    testServerRoute(server, '/api/admin/metrics/applications/checkout/flags', {
        flags: [
            { name: 'pay', project: 'dx' },
            { name: 'bill', project: 'billing' },
        ],
        total: 2,
        limit: 100,
        offset: 0,
    });
    renderPanels({ environments: [activity('production', 2)], projects: [] });

    expect(
        await screen.findByRole('link', {
            name: "In Production the SDKs ask for flags in projects the linked tokens don't cover: billing",
        }),
    ).toHaveAttribute(
        'href',
        '/applications/checkout/flags?environment=production',
    );
});

test('shows nothing to attend to before anything connects', async () => {
    setup([]);
    testServerRoute(server, '/api/admin/client-metrics/applications/checkout', {
        evaluations: [],
    });
    renderPanels({ environments: [], projects: [] });

    await screen.findByText('Connect this application to an environment');
    screen.getByText('Not connected');
    expect(screen.queryByText('Needs attention')).toBeNull();
});

test('links nowhere from a notice there is no page to act on', async () => {
    setup([]);
    renderPanels({
        environments: [
            {
                ...activity('production', 8),
                issues: {
                    missingFeatures: ['gone'],
                    outdatedSdks: [],
                },
            },
        ],
        projects: [],
    });

    await screen.findByText(
        '1 flag the SDKs ask for does not exist in Unleash: gone',
    );
    expect(screen.queryByRole('link', { name: /does not exist/ })).toBeNull();
});

test('says when the environments could not be loaded', async () => {
    setup([]);
    testServerRoute(
        server,
        '/api/admin/environments',
        { message: 'boom' },
        'get',
        500,
    );
    renderPanels({ environments: [activity('production', 8)], projects: [] });

    await screen.findByText(/Could not load the environments/);
});

test('does not read failed evaluations as none', async () => {
    setup([]);
    testServerRoute(
        server,
        '/api/admin/client-metrics/applications/checkout',
        { message: 'boom' },
        'get',
        500,
    );
    renderPanels({ environments: [activity('production', 8)], projects: [] });

    within(
        await screen.findByRole('row', {
            name: /^Production Runs on a token that is not directly linked to this application\..+ 8 /,
        }),
    ).getByText('Unknown');
});
