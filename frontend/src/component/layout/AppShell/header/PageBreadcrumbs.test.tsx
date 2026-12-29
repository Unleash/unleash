import { beforeEach, expect, test } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import useProjects from 'hooks/api/getters/useProjects/useProjects';
import useUiConfig from 'hooks/api/getters/useUiConfig/useUiConfig';
import { PageBreadcrumbs } from './PageBreadcrumbs.tsx';

const server = testServerSetup();

beforeEach(() => {
    testServerRoute(server, '/api/admin/ui-config', {
        versionInfo: { current: { oss: 'version' } },
    });
    testServerRoute(server, '/api/admin/projects', {
        projects: [{ id: 'default', name: 'Default' }],
    });
});

const breadcrumbs = async () =>
    within(await screen.findByRole('navigation', { name: 'Breadcrumbs' }));

const mockEnterprise = (flags = {}) =>
    testServerRoute(server, '/api/admin/ui-config', {
        versionInfo: { current: { enterprise: 'version' } },
        environment: 'Enterprise',
        flags,
    });

const findProjectButton = () =>
    screen.findByRole('button', { name: 'Default' });

const openProjectMenu = async () => {
    await userEvent.click(await findProjectButton());
    return within(await screen.findByRole('menu', { name: 'Default' }));
};

const menuLinks = (menu: Awaited<ReturnType<typeof openProjectMenu>>) =>
    menu.getAllByRole('menuitem').map((item) => item.getAttribute('href'));

test('shows the Home icon with its label as the current page on Home', async () => {
    render(<PageBreadcrumbs />, { route: '/personal' });

    const trail = await breadcrumbs();

    expect(
        trail.getByText('Home').closest('[aria-current="page"]'),
    ).toBeInTheDocument();
    expect(trail.getByTestId('HomeOutlinedIcon')).toBeInTheDocument();
    expect(trail.queryByRole('link')).not.toBeInTheDocument();
});

test('collapses Home to an icon linked to the personal dashboard on other pages', async () => {
    render(<PageBreadcrumbs />, { route: '/projects' });

    const homeLink = (await breadcrumbs()).getByRole('link', { name: 'Home' });

    expect(homeLink).toHaveAttribute('href', '/personal');
    expect(homeLink).not.toHaveTextContent('Home');
});

test('marks only the last breadcrumb as the current page on the project root', async () => {
    render(<PageBreadcrumbs />, { route: '/projects/default' });

    const trail = await breadcrumbs();

    expect(trail.getByRole('button', { name: 'Default' })).not.toHaveAttribute(
        'aria-current',
    );
    expect(
        trail.getByText('Flags').closest('[aria-current="page"]'),
    ).toBeInTheDocument();
});

test('links only the breadcrumbs with a page other than the current one', async () => {
    render(<PageBreadcrumbs />, { route: '/context/create' });

    const trail = await breadcrumbs();

    expect(trail.getByText('Configure workspace')).toBeInTheDocument();
    expect(
        trail.queryByRole('link', { name: 'Configure workspace' }),
    ).not.toBeInTheDocument();
    expect(trail.getByRole('link', { name: 'Context fields' })).toHaveAttribute(
        'href',
        '/context',
    );
});

// Breadcrumbs depend on the ui config and the projects, so asserting there
// are none is only meaningful once both have loaded.
const BreadcrumbSourcesLoaded = () => {
    const uiConfig = useUiConfig();
    const projects = useProjects();
    return uiConfig.loading || projects.loading ? null : 'loaded';
};

test('shows no breadcrumbs on a page without a sidebar item', async () => {
    render(
        <>
            <PageBreadcrumbs />
            <BreadcrumbSourcesLoaded />
        </>,
        { route: '/profile' },
    );

    await screen.findByText('loaded');

    expect(
        screen.queryByRole('navigation', { name: 'Breadcrumbs' }),
    ).not.toBeInTheDocument();
});

test('shows the mode badge next to the project name in the breadcrumb trail', async () => {
    testServerRoute(server, '/api/admin/projects', {
        projects: [{ id: 'default', name: 'Default', mode: 'private' }],
    });

    render(<PageBreadcrumbs />, { route: '/projects/default/change-requests' });

    const projectBreadcrumb = await screen.findByRole('button', {
        name: 'Default Private project',
    });
    expect(
        within(projectBreadcrumb).getByRole('img', { name: 'Private project' }),
    ).toBeInTheDocument();
});

test('shows no breadcrumb for an entity whose name is not known', async () => {
    render(<PageBreadcrumbs />, { route: '/segments/edit/3' });

    const items = (await breadcrumbs()).getAllByRole('listitem');

    expect(items.at(-1)).toHaveTextContent('Segments');
});

test('opens a menu with all the pages of the project from its breadcrumb', async () => {
    mockEnterprise({ feedbackModule: true });
    render(<PageBreadcrumbs />, { route: '/projects/default' });

    const menu = await openProjectMenu();

    await waitFor(() =>
        expect(menuLinks(menu)).toEqual([
            '/projects/default',
            '/projects/default/surveys',
            '/projects/default/change-requests',
            '/projects/default/applications',
            '/projects/default/logs',
            '/projects/default/settings',
        ]),
    );
});

test.each([
    ['/projects/default/logs', 'Event log'],
    ['/projects/default/features/my-flag', 'Flags'],
])('marks only the current project page in the menu on %s', async (route, currentPage) => {
    render(<PageBreadcrumbs />, { route });

    const menu = await openProjectMenu();

    expect(
        menu
            .getAllByRole('menuitem')
            .filter((item) => item.getAttribute('aria-current') === 'page')
            .map((item) => item.textContent),
    ).toEqual([currentPage]);
});

test('goes to the chosen project page and closes the menu', async () => {
    render(<PageBreadcrumbs />, { route: '/projects/default' });
    const menu = await openProjectMenu();

    await userEvent.click(menu.getByRole('menuitem', { name: 'Event log' }));

    await waitFor(() =>
        expect(screen.queryByRole('menu')).not.toBeInTheDocument(),
    );
    expect(window.location.pathname).toBe('/projects/default/logs');
    expect(
        (await breadcrumbs())
            .getByText('Event log')
            .closest('[aria-current="page"]'),
    ).toBeInTheDocument();
});

test('returns focus to the project after choosing a page from a flag page with the keyboard', async () => {
    render(<PageBreadcrumbs />, {
        route: '/projects/default/features/my-flag',
    });
    (await findProjectButton()).focus();

    await userEvent.keyboard('{Enter}{ArrowDown}{Enter}');

    await waitFor(() =>
        expect(screen.queryByRole('menu')).not.toBeInTheDocument(),
    );
    expect(window.location.pathname).toBe('/projects/default/applications');
    expect(await findProjectButton()).toHaveFocus();
});

test('tells assistive technology whether the project menu is open', async () => {
    render(<PageBreadcrumbs />, { route: '/projects/default' });
    const button = await findProjectButton();
    expect(button).toHaveAttribute('aria-expanded', 'false');

    await userEvent.click(button);

    expect(button).toHaveAttribute('aria-expanded', 'true');

    await userEvent.keyboard('{Escape}');

    expect(button).toHaveAttribute('aria-expanded', 'false');
});
