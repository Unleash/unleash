import { expect, test } from 'vitest';
import { http } from 'msw';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import useProjects from 'hooks/api/getters/useProjects/useProjects';
import { FavoriteAction } from 'component/project/ProjectCard/FavoriteAction/FavoriteAction';
import { IntroDialog } from './IntroDialog.tsx';

const server = testServerSetup();

const DefaultProjectFavorite = () => {
    const { projects } = useProjects();
    const project = projects.find(({ id }) => id === 'default');
    return project ? (
        <FavoriteAction id={project.id} isFavorite={project.favorite} />
    ) : null;
};

const noop = () => {};

test('a closed intro does not stop project lists rendered after it from updating', async () => {
    testServerRoute(server, '/api/admin/projects', {
        projects: [{ id: 'default', name: 'Default', favorite: false }],
    });
    server.use(
        http.post('/api/admin/projects/default/favorites', () => {
            testServerRoute(server, '/api/admin/projects', {
                projects: [{ id: 'default', name: 'Default', favorite: true }],
            });
            return new Response(null, { status: 200 });
        }),
    );
    render(
        <>
            <IntroDialog
                open={false}
                onClose={noop}
                onExited={noop}
                onFinish={noop}
            />
            <DefaultProjectFavorite />
        </>,
    );

    await userEvent.click(
        await screen.findByRole('button', { name: 'Add to favorites' }),
    );

    expect(
        await screen.findByRole('button', { name: 'Remove from favorites' }),
    ).toBeInTheDocument();
});
