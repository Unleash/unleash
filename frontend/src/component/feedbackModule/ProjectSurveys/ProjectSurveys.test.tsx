import { expect, test } from 'vitest';
import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import { ProjectSurveys } from './ProjectSurveys.tsx';

const server = testServerSetup();

const defaultFeatures = [{ name: 'survey-checkout' }];

const setupApi = (features: object[] = defaultFeatures) => {
    testServerRoute(server, '/api/admin/ui-config', {
        flags: { feedbackModule: true },
    });
    testServerRoute(
        server,
        '/api/admin/search/features',
        { features, total: features.length },
        'get',
        200,
        {
            project: 'IS:alpha',
            tag: 'INCLUDE:__internal__:survey',
            sortBy: 'name',
        },
    );
};

const renderPage = () =>
    render(
        <Routes>
            <Route
                path='/projects/:projectId/surveys'
                element={<ProjectSurveys />}
            />
        </Routes>,
        { route: '/projects/alpha/surveys' },
    );

test("links to each of the project's survey flags", async () => {
    setupApi();

    renderPage();

    expect(
        await screen.findByRole('link', { name: 'survey-checkout' }),
    ).toHaveAttribute('href', '/projects/alpha/features/survey-checkout');
});

test('tells the user when the project has no surveys', async () => {
    setupApi([]);

    renderPage();

    expect(
        await screen.findByText('No surveys in this project yet.'),
    ).toBeInTheDocument();
});
