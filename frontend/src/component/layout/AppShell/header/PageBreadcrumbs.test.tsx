import { beforeEach, expect, test } from 'vitest';
import { screen, within } from '@testing-library/react';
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

    expect(trail.getByRole('link', { name: 'Default' })).toHaveAttribute(
        'href',
        '/projects/default',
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

    const projectBreadcrumb = await screen.findByRole('link', {
        name: 'Default Private project',
    });
    expect(
        within(projectBreadcrumb).getByRole('img', { name: 'Private project' }),
    ).toBeInTheDocument();
});
