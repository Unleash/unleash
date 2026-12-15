import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { render } from 'utils/testRenderer';
import { expect, test } from 'vitest';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import { ViewIntegration } from './ViewIntegration.tsx';

const server = testServerSetup();

const renderAt = (route: string) => {
    testServerRoute(server, '/api/admin/ui-config', {});

    return render(
        <Routes>
            <Route
                path='/integrations/view/:providerId'
                element={<ViewIntegration />}
            />
        </Routes>,
        { route },
    );
};

test.each([
    ['jira', 'Jira'],
    ['edge', 'Unleash Edge'],
])('shows the %s integration page', async (providerId, title) => {
    renderAt(`/integrations/view/${providerId}`);

    expect(
        await screen.findByRole('heading', { level: 1, name: title }),
    ).toBeInTheDocument();
});

test.each([
    'slack-app',
    'constructor',
])('shows not found for %s, which has no integration page', async (providerId) => {
    renderAt(`/integrations/view/${providerId}`);

    expect(
        await screen.findByText(
            "Ooops. That's a page we haven't toggled on yet.",
        ),
    ).toBeInTheDocument();
});
