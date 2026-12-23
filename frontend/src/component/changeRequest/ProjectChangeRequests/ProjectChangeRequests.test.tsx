import { expect, test } from 'vitest';
import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { setNewNavigationEnabled } from 'hooks/useNewNavigation';
import { enableNewNavigation } from 'utils/testNewNavigation';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import { ProjectChangeRequests } from './ProjectChangeRequests.tsx';

const server = testServerSetup();

const setupApi = () => {
    testServerRoute(server, '/api/admin/ui-config', {
        versionInfo: { current: { enterprise: 'version' } },
        flags: { improvedSidebarNavigation: true },
    });
    testServerRoute(server, '/api/admin/projects/alpha/change-requests', []);
};

const renderPage = () =>
    render(
        <Routes>
            <Route
                path='/projects/:projectId/change-requests'
                element={<ProjectChangeRequests />}
            />
        </Routes>,
        { route: '/projects/alpha/change-requests' },
    );

test('shows a title with the tabs and search in the new navigation', async () => {
    setupApi();
    enableNewNavigation();

    renderPage();

    expect(
        await screen.findByRole('heading', { name: 'Change requests' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Open (0)' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Closed (0)' })).toBeInTheDocument();
    expect(
        screen.getByRole('textbox', { name: /Search and Filter/ }),
    ).toBeInTheDocument();
});

test('shows no title in the classic navigation', async () => {
    setupApi();
    setNewNavigationEnabled(false, { isServerBacked: false });

    renderPage();

    expect(
        await screen.findByRole('tab', { name: 'Open (0)' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Change requests')).not.toBeInTheDocument();
});
