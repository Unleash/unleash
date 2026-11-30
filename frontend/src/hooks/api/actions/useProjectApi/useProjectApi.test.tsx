import { expect, test } from 'vitest';
import { http } from 'msw';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import { MyProjectsSection } from 'component/layout/AppShell/projects/MyProjectsSection';
import useProjects from 'hooks/api/getters/useProjects/useProjects';
import useProjectApi from './useProjectApi.ts';

const server = testServerSetup();

const setupApi = ({
    projects = [],
    archivedProjects = [],
}: {
    projects?: string[];
    archivedProjects?: string[];
}) => {
    const toProjects = (ids: string[]) => ({
        projects: ids.map((id) => ({ id, name: id })),
    });
    testServerRoute(server, '/api/admin/projects', toProjects(projects));
    testServerRoute(
        server,
        '/api/admin/projects',
        toProjects(archivedProjects),
        'get',
        200,
        { archived: 'true' },
    );
    testServerRoute(server, '/api/admin/user/profile', { projects });
};

const ProjectAction = ({
    run,
}: {
    run: (api: ReturnType<typeof useProjectApi>) => Promise<unknown>;
}) => {
    const api = useProjectApi();

    return (
        <button type='button' onClick={() => run(api)}>
            Run project action
        </button>
    );
};

const ArchivedProjects = () => {
    const { projects, loading } = useProjects({ archived: true });

    if (loading) {
        return null;
    }

    return (
        <p>Archived: {projects.map(({ name }) => name).join(', ') || 'none'}</p>
    );
};

const runProjectAction = () =>
    userEvent.click(screen.getByRole('button', { name: 'Run project action' }));

test('shows a created project in My projects', async () => {
    setupApi({ projects: ['alpha'] });
    server.use(
        http.post('/api/admin/projects', () => {
            setupApi({ projects: ['alpha', 'beta'] });
            return Response.json({ id: 'beta', name: 'beta' });
        }),
    );
    render(
        <>
            <MyProjectsSection />
            <ProjectAction
                run={(api) => api.createProject({ id: 'beta', name: 'beta' })}
            />
        </>,
    );
    await screen.findByRole('button', { name: 'alpha' });

    await runProjectAction();

    expect(
        await screen.findByRole('button', { name: 'beta' }),
    ).toBeInTheDocument();
});

test('removes an archived project from My projects', async () => {
    setupApi({ projects: ['alpha'] });
    server.use(
        http.post('/api/admin/projects/archive/alpha', () => {
            setupApi({ archivedProjects: ['alpha'] });
            return new Response(null, { status: 200 });
        }),
    );
    render(
        <>
            <MyProjectsSection />
            <ProjectAction run={(api) => api.archiveProject('alpha')} />
        </>,
    );
    await screen.findByRole('button', { name: 'alpha' });

    await runProjectAction();

    await waitFor(() =>
        expect(
            screen.queryByRole('button', { name: 'alpha' }),
        ).not.toBeInTheDocument(),
    );
});

test.each([
    {
        outcome: 'deleted',
        method: 'delete' as const,
        path: '/api/admin/projects/alpha',
        run: (api: ReturnType<typeof useProjectApi>) =>
            api.deleteProject('alpha'),
    },
    {
        outcome: 'revived',
        method: 'post' as const,
        path: '/api/admin/projects/revive/alpha',
        run: (api: ReturnType<typeof useProjectApi>) =>
            api.reviveProject('alpha'),
    },
])('removes a $outcome project from the archived projects list', async ({
    method,
    path,
    run,
}) => {
    setupApi({ archivedProjects: ['alpha'] });
    server.use(
        http[method](path, () => {
            setupApi({});
            return new Response(null, { status: 200 });
        }),
    );
    render(
        <>
            <ArchivedProjects />
            <ProjectAction run={run} />
        </>,
    );
    await screen.findByText('Archived: alpha');

    await runProjectAction();

    expect(await screen.findByText('Archived: none')).toBeInTheDocument();
});
