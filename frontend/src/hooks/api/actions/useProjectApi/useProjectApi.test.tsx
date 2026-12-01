import { expect, test } from 'vitest';
import { http } from 'msw';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import { MyProjectsSection } from 'component/layout/AppShell/projects/MyProjectsSection';
import useProjects from 'hooks/api/getters/useProjects/useProjects';
import type { ProjectSchema } from 'openapi';
import useProjectApi from './useProjectApi.ts';

const server = testServerSetup();

type TestProject =
    | string
    | ({ id: string } & Partial<Pick<ProjectSchema, 'name' | 'mode'>>);

const toProjects = (entries: TestProject[]) =>
    entries.map((entry) =>
        typeof entry === 'string'
            ? { id: entry, name: entry }
            : { name: entry.id, ...entry },
    );

const setupApi = ({
    projects = [],
    archivedProjects = [],
}: {
    projects?: TestProject[];
    archivedProjects?: TestProject[];
}) => {
    const activeProjects = toProjects(projects);
    testServerRoute(server, '/api/admin/projects', {
        projects: activeProjects,
    });
    testServerRoute(
        server,
        '/api/admin/projects',
        { projects: toProjects(archivedProjects) },
        'get',
        200,
        { archived: 'true' },
    );
    testServerRoute(server, '/api/admin/user/profile', {
        projects: activeProjects.map(({ id }) => id),
    });
};

type ProjectActionRun = (
    api: ReturnType<typeof useProjectApi>,
) => Promise<unknown>;

const ProjectAction = ({ run }: { run: ProjectActionRun }) => {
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

const renderMyProjectsWith = async (run: ProjectActionRun) => {
    render(
        <>
            <MyProjectsSection />
            <ProjectAction run={run} />
        </>,
    );
    await screen.findByRole('button', { name: 'alpha' });
};

test('shows a created project in My projects', async () => {
    setupApi({ projects: ['alpha'] });
    server.use(
        http.post('/api/admin/projects', () => {
            setupApi({ projects: ['alpha', 'beta'] });
            return Response.json({ id: 'beta', name: 'beta' });
        }),
    );
    await renderMyProjectsWith((api) =>
        api.createProject({ id: 'beta', name: 'beta' }),
    );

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
    await renderMyProjectsWith((api) => api.archiveProject('alpha'));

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

test('shows a renamed project in My projects', async () => {
    setupApi({ projects: ['alpha'] });
    server.use(
        http.put('/api/admin/projects/alpha', () => {
            setupApi({ projects: [{ id: 'alpha', name: 'Alpha renamed' }] });
            return new Response(null, { status: 200 });
        }),
    );
    await renderMyProjectsWith((api) =>
        api.editProject('alpha', { name: 'Alpha renamed' }),
    );

    await runProjectAction();

    expect(
        await screen.findByRole('button', { name: 'Alpha renamed' }),
    ).toBeInTheDocument();
});

test('shows the new collaboration mode of a project in My projects', async () => {
    setupApi({ projects: ['alpha'] });
    server.use(
        http.put('/api/admin/projects/alpha/settings', () => {
            setupApi({ projects: [{ id: 'alpha', mode: 'private' }] });
            return new Response(null, { status: 200 });
        }),
    );
    await renderMyProjectsWith((api) =>
        api.editProjectSettings('alpha', { mode: 'private' }),
    );

    await runProjectAction();

    expect(
        await screen.findByRole('img', { name: 'Private project' }),
    ).toBeInTheDocument();
});
