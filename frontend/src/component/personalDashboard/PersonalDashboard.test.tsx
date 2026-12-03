import { expect, test } from 'vitest';
import { PersonalDashboard } from './PersonalDashboard.tsx';
import { render } from 'utils/testRenderer';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { testServerRoute, testServerSetup } from 'utils/testServer';

const server = testServerSetup();

test('lists my projects in the order the projects page shows when sorted by last updated', async () => {
    testServerRoute(server, '/api/admin/user', {
        user: { name: 'Unleash User' },
    });
    testServerRoute(server, '/api/admin/user/profile', {
        projects: ['member-b', 'member-a'],
    });
    testServerRoute(server, '/api/admin/projects', {
        projects: [
            {
                id: 'member-a',
                name: 'member-a',
                createdAt: '2024-01-01T00:00:00.000Z',
            },
            { id: 'not-mine', name: 'not-mine' },
            {
                id: 'member-b',
                name: 'member-b',
                createdAt: '2023-01-01T00:00:00.000Z',
                lastUpdatedAt: '2024-06-01T00:00:00.000Z',
            },
            { id: 'favorite', name: 'zz-favorite', favorite: true },
        ],
    });

    render(<PersonalDashboard />);

    const panel = await screen.findByRole('region', { name: 'My projects' });
    await within(panel).findByRole('link', { name: /zz-favorite/ });
    const cardLinks = within(panel)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'))
        .filter((href) => href?.startsWith('/projects/'));
    expect(cardLinks).toEqual([
        '/projects/favorite',
        '/projects/member-b',
        '/projects/member-a',
    ]);
});

const renderRecentFlagsPanel = () => {
    render(<PersonalDashboard />);

    return screen.findByRole('region', { name: 'Recent feature flags' });
};

test('lists the flags I recently worked on', async () => {
    testServerRoute(server, '/api/admin/user/recent-flags', {
        flags: [{ name: 'recent-flag', project: 'projectId' }],
    });

    const panel = await renderRecentFlagsPanel();

    const flagLink = await within(panel).findByRole('link', {
        name: 'recent-flag',
    });
    expect(flagLink.getAttribute('href')).toBe(
        '/projects/projectId/features/recent-flag',
    );
});

test('hides the link to all flags when I have not worked on any flags', async () => {
    testServerRoute(server, '/api/admin/user/recent-flags', { flags: [] });

    const panel = await renderRecentFlagsPanel();

    await within(panel).findByText('You don’t have any flags here yet.');
    expect(
        within(panel).queryByRole('link', { name: 'View all flags' }),
    ).not.toBeInTheDocument();
});

test('keeps the link to all flags when recent flags fail to load', async () => {
    testServerRoute(server, '/api/admin/user/recent-flags', {}, 'get', 500);

    const panel = await renderRecentFlagsPanel();

    await within(panel).findByText("We couldn't load your feature flags.");
    expect(
        within(panel).getByRole('link', { name: 'View all flags' }),
    ).toBeInTheDocument();
});

test('remembers an expanded event timeline when the dashboard is reopened', async () => {
    const dashboard = render(<PersonalDashboard />);

    await userEvent.click(
        await screen.findByRole('button', { name: /Event timeline/ }),
    );
    dashboard.unmount();
    render(<PersonalDashboard />);

    expect(
        await screen.findByRole('button', { name: /Event timeline/ }),
    ).toHaveAttribute('aria-expanded', 'true');
});
