import { beforeEach, expect, test } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import { ADMIN } from '@server/types/permissions';
import { ApplicationFlags } from './ApplicationFlags.tsx';

const server = testServerSetup();

// the picked environment is remembered per application
beforeEach(() => {
    window.localStorage.clear();
});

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

const token = (extra: object = {}) => ({
    tokenName: 'checkout-production',
    type: 'backend',
    environment: 'production',
    projects: ['dx'],
    createdAt: '2026-11-17T10:00:00.000Z',
    ...extra,
});

let tokensLoaded = false;
let searches: { query: string; environment: string | null }[] = [];

const setup = ({
    evaluations = [
        evaluation('development', 44_000),
        evaluation('production', 700_000),
        evaluation('production', 500_000),
    ],
    flags = { production: [flag('checkout')] } as Record<string, object[]>,
    searchResults = [] as object[],
    tokens = [] as object[],
} = {}) => {
    testServerRoute(server, '/api/admin/ui-config', {});
    testServerRoute(server, '/api/admin/projects', {
        projects: [{ id: 'dx', name: 'Developer Experience' }],
    });
    testServerRoute(server, '/api/admin/environments', {
        environments: [
            {
                name: 'development',
                type: 'development',
                sortOrder: 1,
                enabled: true,
            },
            {
                name: 'production',
                type: 'production',
                sortOrder: 2,
                enabled: true,
            },
            { name: 'retired', type: 'test', sortOrder: 3, enabled: true },
        ],
    });
    testServerRoute(server, '/api/admin/client-metrics/applications/checkout', {
        evaluations,
    });
    tokensLoaded = false;
    searches = [];
    server.use(
        http.get('/api/admin/api-tokens', () => {
            tokensLoaded = true;
            return HttpResponse.json({ tokens });
        }),
        http.get(
            '/api/admin/metrics/applications/checkout/flags',
            ({ request }) => {
                const params = new URL(request.url).searchParams;
                const query = params.get('query');
                if (query) {
                    searches.push({
                        query,
                        environment: params.get('environment'),
                    });
                }
                const found = query
                    ? searchResults
                    : (flags[params.get('environment') ?? ''] ?? []);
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
        {
            route: '/applications/checkout/flags',
            permissions: [{ permission: ADMIN }],
        },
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
    expect(
        await within(checkout).findByRole('link', {
            name: 'Developer Experience',
        }),
    ).toHaveAttribute('href', '/projects/dx');
    within(checkout).getByText('1,000');
    within(checkout).getByText('76%');
    await userEvent.hover(within(checkout).getByText('76%'));
    await screen.findByRole('tooltip', {
        name: '760 of 1,000 evaluations returned enabled',
    });
    within(checkout).getByText('Within the last hour');
    within(checkout).getByText('Archived');
    within(checkout).getByText('Stale');
    expect(
        within(checkout).getByRole('link', { name: 'checkout' }),
    ).toHaveAttribute('href', '/projects/dx/features/checkout');
    const payments = await flagRow('payments');
    within(payments).getByText('85,000');
    within(payments).getByText('0%');
    within(payments).getByText('Within the last 4 hours');
});

test('starts on production, with all its evaluations added up', async () => {
    setup();
    renderTab();

    await flagRow('checkout');
    expect(
        screen.getByRole('button', { name: /^Environment/ }),
    ).toHaveTextContent('Production · 1.2M evaluations');
});

test('shows another environment when it is picked', async () => {
    setup({
        flags: {
            production: [flag('checkout')],
            development: [flag('new-search')],
        },
    });
    renderTab();

    await flagRow('checkout');
    await userEvent.click(screen.getByRole('button', { name: /^Environment/ }));
    await userEvent.click(
        screen.getByRole('option', { name: 'Development · 44K evaluations' }),
    );

    await flagRow('new-search');
    expect(screen.queryByText('checkout')).toBeNull();
});

test('opens the menu with one environment, and greys out those with nothing to show', async () => {
    setup({
        evaluations: [evaluation('development', 700)],
        flags: { development: [flag('new-search')] },
    });
    renderTab();

    await flagRow('new-search');
    await userEvent.click(screen.getByRole('button', { name: /^Environment/ }));

    screen.getByRole('option', { name: 'Development · 700 evaluations' });
    expect(
        screen.getByRole('option', { name: 'Production · no evaluations' }),
    ).toHaveAttribute('aria-disabled', 'true');
});

test('says when nothing was evaluated', async () => {
    setup({ evaluations: [] });
    renderTab();

    await screen.findByText(/No flag evaluations in the last 24 hours/);
    expect(screen.queryByRole('button', { name: /^Environment/ })).toBeNull();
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

test('does not round a few enabled evaluations down to none, or nearly all up to all', async () => {
    setup({
        flags: {
            production: [
                flag('rare', { yes: 1, no: 999 }),
                flag('common', { yes: 999, no: 1 }),
                flag('always', { yes: 5, no: 0 }),
            ],
        },
    });
    renderTab();

    within(await flagRow('rare')).getByText('<1%');
    within(await flagRow('common')).getByText('>99%');
    within(await flagRow('always')).getByText('100%');
});

test('searches the flags of the picked environment by name', async () => {
    setup({
        flags: { production: [flag('checkout'), flag('payments')] },
        searchResults: [flag('payments')],
    });
    renderTab();
    await flagRow('checkout');

    await userEvent.type(screen.getByPlaceholderText(/Search/), 'pay');

    await waitFor(() => expect(screen.queryByText('checkout')).toBeNull());
    await screen.findByRole('link', { name: /pay\s*ments/ });
    expect(searches.at(-1)).toEqual({
        query: 'pay',
        environment: 'production',
    });
});

test('says when no flag matches the search', async () => {
    setup();
    renderTab();
    await flagRow('checkout');

    await userEvent.type(screen.getByPlaceholderText(/Search/), 'zzz');

    await screen.findByText('No flags found matching “zzz”');
});

test('says why coverage is unknown when no token is linked in the environment', async () => {
    setup({ tokens: [] });
    renderTab();

    await flagRow('checkout');
    await screen.findByText(
        /No active token is linked in Production, so Unleash can't check whether the token this application runs on covers these flags\./,
    );
});

test('points out a flag the linked tokens of the environment do not cover', async () => {
    setup({
        flags: {
            production: [flag('checkout'), flag('audit', { project: 'sa' })],
        },
        tokens: [token()],
    });
    renderTab();

    const audit = await flagRow('audit');
    expect(
        await within(audit).findByRole('link', {
            name: 'Not covered by linked tokens',
        }),
    ).toHaveAttribute('href', '/applications/checkout/tokens');
    expect(
        within(await flagRow('checkout')).queryByText(
            'Not covered by linked tokens',
        ),
    ).toBeNull();
});

test.each([
    ['is for another environment', token({ environment: 'development' })],
    ['has expired', token({ expiresAt: '2026-11-18T10:00:00.000Z' })],
])('says nothing about coverage when the only linked token %s', async (_, linked) => {
    setup({
        flags: { production: [flag('audit', { project: 'sa' })] },
        tokens: [linked],
    });
    renderTab();

    await flagRow('audit');
    await waitFor(() => expect(tokensLoaded).toBe(true));
    expect(screen.queryByText('Not covered by linked tokens')).toBeNull();
    await screen.findByText(/No active token is linked in Production/);
});

test('counts every flag as covered by a linked token for all projects', async () => {
    setup({
        flags: { production: [flag('audit', { project: 'sa' })] },
        tokens: [token(), token({ projects: ['*'] })],
    });
    renderTab();

    await flagRow('audit');
    await waitFor(() => expect(tokensLoaded).toBe(true));
    expect(screen.queryByText('Not covered by linked tokens')).toBeNull();
});
