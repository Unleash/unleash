import { expect, test } from 'vitest';
import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import { ApplicationFlags } from './ApplicationFlags.tsx';

const server = testServerSetup();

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

test('starts on production, with all its evaluations added up', async () => {
    setup();
    renderTab();

    await screen.findByText('Production · 1.2M evaluations');
});

test('starts on the first environment when none is production', async () => {
    setup({ evaluations: [evaluation('development', 700)] });
    renderTab();

    await screen.findByText('Development · 700 evaluations');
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
