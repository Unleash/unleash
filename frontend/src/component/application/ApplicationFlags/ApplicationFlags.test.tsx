import { expect, test } from 'vitest';
import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import { ApplicationFlags } from './ApplicationFlags.tsx';

const server = testServerSetup();

const flag = (name: string, extra: object = {}) => ({
    name,
    project: 'dx',
    yes: 760,
    no: 240,
    lastSeenAt: new Date().toISOString(),
    archived: false,
    stale: false,
    ...extra,
});

const evaluation = (environment: string, count: number) => ({
    environment,
    timestamp: new Date().toISOString(),
    count,
});

const setup = ({
    evaluations = [
        evaluation('development', 44_000),
        evaluation('production', 700_000),
        evaluation('production', 500_000),
    ],
    flags = { production: [flag('checkout')] } as Record<string, object[]>,
} = {}) => {
    testServerRoute(server, '/api/admin/ui-config', {});
    testServerRoute(server, '/api/admin/environments', {
        environments: [
            { name: 'development', type: 'development', sortOrder: 1 },
            { name: 'production', type: 'production', sortOrder: 2 },
        ],
    });
    testServerRoute(server, '/api/admin/client-metrics/applications/checkout', {
        evaluations,
    });
    server.use(
        http.get(
            '/api/admin/metrics/applications/checkout/flags',
            ({ request }) => {
                const environment =
                    new URL(request.url).searchParams.get('environment') ?? '';
                const found = flags[environment] ?? [];
                return HttpResponse.json({
                    flags: found,
                    total: found.length,
                    limit: 25,
                    offset: 0,
                });
            },
        ),
    );
};

const renderTab = () =>
    render(
        <Routes>
            <Route
                path='/applications/:name/flags'
                element={<ApplicationFlags />}
            />
        </Routes>,
        { route: '/applications/checkout/flags' },
    );

const flagRow = async (name: string) =>
    (await screen.findByText(name)).closest('tr') as HTMLElement;

test('lists the evaluated flags with what they evaluated to', async () => {
    setup({
        flags: {
            production: [
                flag('checkout', { archived: true, stale: true }),
                flag('payments', {
                    yes: 0,
                    no: 85_000,
                    lastSeenAt: new Date(
                        Date.now() - 3 * 60 * 60 * 1000,
                    ).toISOString(),
                }),
            ],
        },
    });
    renderTab();

    const checkout = await flagRow('checkout');
    within(checkout).getByText('dx');
    expect(checkout).toHaveTextContent('760 of 1,000 enabled');
    within(checkout).getByText('Within the last hour');
    within(checkout).getByText('Archived');
    within(checkout).getByText('Stale');
    expect(
        within(checkout).getByRole('link', { name: 'checkout' }),
    ).toHaveAttribute('href', '/projects/dx/features/checkout');
    const payments = await flagRow('payments');
    expect(payments).toHaveTextContent('0 of 85,000 enabled');
    within(payments).getByText('Within the last 4 hours');
    screen.getByText('Only flags in projects you can access are shown.');
});

test('starts on production, with all its evaluations added up', async () => {
    setup();
    renderTab();

    await flagRow('checkout');
    screen.getByText('Production · 1.2M evaluations');
});

test('starts on the first environment when none is production', async () => {
    setup({
        evaluations: [evaluation('development', 700)],
        flags: { development: [flag('new-search')] },
    });
    renderTab();

    await flagRow('new-search');
    screen.getByText('Development · 700 evaluations');
});

test('says when nothing was evaluated', async () => {
    setup({ evaluations: [] });
    renderTab();

    await screen.findByText(/No flag evaluations in the last 24 hours/);
    expect(screen.queryByText(/evaluations$/)).toBeNull();
});

test('says when the evaluations could not be loaded', async () => {
    setup();
    testServerRoute(
        server,
        '/api/admin/client-metrics/applications/checkout',
        { message: 'boom' },
        'get',
        500,
    );
    renderTab();

    await screen.findByText(/Could not load the flag evaluations/);
    expect(screen.queryByText(/No flag evaluations/)).toBeNull();
});

test('says when the evaluated flags cannot be shown', async () => {
    setup({ flags: {} });
    renderTab();

    await screen.findByText(/No flags to show/);
    screen.getByText('Only flags in projects you can access are shown.');
});

test('says when the flags could not be loaded', async () => {
    setup();
    testServerRoute(
        server,
        '/api/admin/metrics/applications/checkout/flags',
        { message: 'boom' },
        'get',
        500,
    );
    renderTab();

    await screen.findByText(/Could not load the flags/);
    expect(screen.queryByText(/No flags to show/)).toBeNull();
});
