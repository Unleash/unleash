import { expect, test } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import { Route, Routes } from 'react-router';
import { ConnectedInstances } from './ConnectedInstances.tsx';
import type { ApplicationEnvironmentInstancesSchemaInstancesItem } from 'openapi';

const server = testServerSetup();

const setupApi = (
    instances: ApplicationEnvironmentInstancesSchemaInstancesItem[],
    flags = {},
) => {
    testServerRoute(server, '/api/admin/metrics/applications/my-app/overview', {
        environments: [
            { name: 'development', instanceCount: instances.length },
            { name: 'production', instanceCount: 1 },
        ],
    });
    testServerRoute(server, '/api/admin/ui-config', { flags });
    testServerRoute(
        server,
        '/api/admin/metrics/instances/my-app/environment/development',
        {
            instances,
        },
    );
    testServerRoute(
        server,
        '/api/admin/metrics/instances/my-app/environment/production',
        {
            instances: [
                {
                    instanceId: 'prodInstance',
                    clientIp: 'irrelevant',
                    lastSeen: '2024-02-26T14:00:59.980Z',
                    sdkVersion: 'irrelevant',
                },
            ],
        },
    );
};

test('Display connected instances', async () => {
    setupApi([
        {
            instanceId: 'devInstance1',
            clientIp: '192.168.0.1',
            lastSeen: '2024-02-26T15:00:59.980Z',
            sdkVersion: 'unleash-client-node:5.5.0',
        },
        {
            instanceId: 'devInstance2',
            clientIp: '192.168.0.2',
            lastSeen: '2024-02-26T14:00:59.980Z',
            sdkVersion: 'unleash-client-node:5.5.1',
        },
    ]);
    render(
        <Routes>
            <Route
                path={'/applications/:name/instances'}
                element={<ConnectedInstances />}
            />
        </Routes>,
        {
            route: '/applications/my-app/instances',
        },
    );

    await screen.findByText('development');
    const prodButton = await screen.findByText('production');
    await screen.findByText('devInstance1');
    await screen.findByText('devInstance2');
    await screen.findByText('192.168.0.1');
    await screen.findByText('192.168.0.2');
    await screen.findByText('unleash-client-node:5.5.0');
    await screen.findByText('unleash-client-node:5.5.1');
    expect(screen.queryByText('prodInstance')).not.toBeInTheDocument();

    // check order
    const [, row1, row2] = screen.getAllByRole('row');
    expect(row1.textContent?.includes('devInstance1')).toBe(true);
    expect(row2.textContent?.includes('devInstance2')).toBe(true);

    // switch tab
    prodButton.click();

    await screen.findByText('prodInstance');
    expect(screen.queryByText('devInstance1')).not.toBeInTheDocument();
    expect(window.location.href).toContain(
        'applications/my-app/instances?environment=production',
    );
});

test('Display no connected instances', async () => {
    setupApi([]);
    render(
        <Routes>
            <Route
                path={'/applications/:name/instances'}
                element={<ConnectedInstances />}
            />
        </Routes>,
        {
            route: '/applications/my-app/instances',
        },
    );

    await screen.findByText('development');
    await screen.findByText('production');
    await screen.findByText(
        "There's no data for any connected instances to display. Have you configured your clients correctly?",
    );
});

const renderInstances = (route = '/applications/my-app/instances') =>
    render(
        <Routes>
            <Route
                path={'/applications/:name/instances'}
                element={<ConnectedInstances />}
            />
        </Routes>,
        { route },
    );

test('shows a page of instances at a time, and starts again at the first page in another environment', async () => {
    setupApi(
        Array.from({ length: 30 }, (_, index) => ({
            instanceId: `devInstance${index}`,
            lastSeen: new Date(2024, 1, 26, 12, index).toISOString(),
        })),
    );
    renderInstances();

    await screen.findByText('Showing 1-25 items out of 30');
    expect(screen.getAllByRole('row')).toHaveLength(26);
    screen.getByText('devInstance29');
    expect(screen.queryByText('devInstance4')).not.toBeInTheDocument();

    await userEvent.click(
        within(
            screen.getByText('Page 1 of 2').parentElement as HTMLElement,
        ).getByRole('button'),
    );

    await screen.findByText('Showing 26-30 items out of 30');
    screen.getByText('devInstance4');

    await userEvent.click(screen.getByRole('button', { name: 'production' }));

    await screen.findByText('prodInstance');
});

test('with the application overview, switches environment with the dropdown the other tabs use', async () => {
    setupApi([{ instanceId: 'devInstance1' }, { instanceId: 'devInstance2' }], {
        applicationOverview: true,
    });
    renderInstances();

    await screen.findByText('devInstance1');
    await userEvent.click(
        screen.getByRole('button', {
            name: 'Environment: Development · 2 instances',
        }),
    );
    await userEvent.click(await screen.findByText('Production · 1 instance'));

    await screen.findByText('prodInstance');
    expect(screen.queryByText('devInstance1')).not.toBeInTheDocument();
});

test('shows the first environment when a link names one that no longer reports', async () => {
    setupApi([{ instanceId: 'devInstance1' }]);
    renderInstances('/applications/my-app/instances?environment=retired');

    await screen.findByText('devInstance1');
});
