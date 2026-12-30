import { expect, test } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import { PaginatedApplicationList } from './PaginatedApplicationList.tsx';
import type { ApplicationSchema } from 'openapi';
import { UPDATE_APPLICATION } from 'component/providers/AccessProvider/permissions';

const server = testServerSetup();

const setupApi = (applications: ApplicationSchema[]) => {
    testServerRoute(server, '/api/admin/metrics/applications', {
        applications,
        total: applications.length,
    });
    testServerRoute(server, '/api/admin/ui-config', {});
};

test('Display applications list', async () => {
    setupApi([{ appName: 'myApp1' }, { appName: 'myApp2' }]);
    render(<PaginatedApplicationList />);

    await screen.findByText('myApp1');
    await screen.findByText('myApp2');
    const nameColumn = screen.queryAllByText('Name')[0];

    nameColumn.click();
    expect(window.location.href).toContain(
        '?offset=0&sortBy=appName&sortOrder=desc',
    );
});

test('Display no applications connected', async () => {
    setupApi([]);
    render(<PaginatedApplicationList />);

    await screen.findByText(/To connect your application to Unleash/);
    expect(screen.queryByText('New application')).not.toBeInTheDocument();
});

test('opens the create application dialog while applicationOverview is on', async () => {
    setupApi([]);
    testServerRoute(server, '/api/admin/ui-config', {
        flags: { applicationOverview: true },
    });
    render(<PaginatedApplicationList />, {
        permissions: [{ permission: UPDATE_APPLICATION }],
    });

    await userEvent.click(await screen.findByText('New application'));

    await screen.findByLabelText('Name');
});

test('describes applications and shows where each is connected and its linked projects while applicationOverview is on', async () => {
    setupApi([
        {
            appName: 'myApp1',
            usage: [{ project: '*', environments: ['old', 'development'] }],
            connectedEnvironments: ['development'],
            linkedTokens: [
                {
                    environment: 'development',
                    expiresAt: null,
                    projects: ['default'],
                },
            ],
        },
        { appName: 'myApp2', connectedEnvironments: [], linkedTokens: [] },
    ]);
    testServerRoute(server, '/api/admin/ui-config', {
        flags: { applicationOverview: true },
    });
    render(<PaginatedApplicationList />);

    await screen.findByText(/by the app name it reported/);
    await screen.findByText('1 environment');
    expect(screen.getByText('1 project')).toBeInTheDocument();
    expect(screen.getByText('Not connected')).toBeInTheDocument();
    expect(screen.getByText('Environments')).toBeInTheDocument();
    expect(screen.getByText('Projects')).toBeInTheDocument();
    expect(screen.queryByText('Project(environment)')).not.toBeInTheDocument();
});

test('explains how applications appear when there are none and applicationOverview is on', async () => {
    setupApi([]);
    testServerRoute(server, '/api/admin/ui-config', {
        flags: { applicationOverview: true },
    });
    render(<PaginatedApplicationList />);

    await screen.findByText(/An application appears here when an SDK/);
    expect(screen.getByText('Connect an SDK')).toBeInTheDocument();
});
