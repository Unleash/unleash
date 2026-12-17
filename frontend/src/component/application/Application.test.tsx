import { expect, test } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import { ADMIN } from '@server/types/permissions';
import { Application } from './Application.tsx';

const server = testServerSetup();

const renderApplication = (
    applicationOverview: boolean,
    linkedTokens: { tokenName: string }[] = [],
) => {
    testServerRoute(server, '/api/admin/ui-config', {
        flags: { applicationOverview },
    });
    testServerRoute(server, '/api/admin/metrics/applications/checkout', {
        appName: 'checkout',
    });
    testServerRoute(
        server,
        '/api/admin/metrics/applications/checkout/overview',
        {
            environments: [],
            projects: [],
            featureCount: 0,
            issues: { missingStrategies: [] },
        },
    );
    testServerRoute(server, '/api/admin/api-tokens', { tokens: linkedTokens });

    render(
        <Routes>
            <Route path='/applications/:name/*' element={<Application />} />
        </Routes>,
        {
            route: '/applications/checkout',
            permissions: [{ permission: ADMIN }],
        },
    );
};

test('without the flag, the page has no Tokens tab and can delete the application', async () => {
    renderApplication(false);

    await screen.findByRole('button', { name: 'Delete application' });
    screen.getByRole('tab', { name: 'Overview' });
    expect(screen.queryByRole('tab', { name: /Tokens/ })).toBeNull();
});

test('with the flag, the tabs are Overview, Flags, Instances and Tokens, without counts', async () => {
    renderApplication(true);

    await screen.findByRole('tab', { name: 'Tokens' });
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
        'Overview',
        'Flags',
        'Instances',
        'Tokens',
    ]);
    screen.getByRole('button', { name: 'Delete application' });
    expect(screen.queryByRole('button', { name: 'Create token' })).toBeNull();
});

test('says removes the application and its instances from Unleash, before deleting it', async () => {
    renderApplication(true);

    await userEvent.click(
        await screen.findByRole('button', { name: 'Delete application' }),
    );

    await screen.findByText(
        /removes the application and its instances from Unleash/,
    );
    expect(screen.getByRole('button', { name: "Yes, I'm sure" })).toBeEnabled();
});

test('says number of linked tokens that keep an application from being deleted', async () => {
    renderApplication(true, [
        { tokenName: 'checkout-production' },
        { tokenName: 'checkout-development' },
    ]);

    await userEvent.click(
        await screen.findByRole('button', { name: 'Delete application' }),
    );

    await screen.findByText(
        /2 tokens are linked to this application.+please, delete them first\./,
    );
    expect(
        screen.getByRole('button', { name: "Yes, I'm sure" }),
    ).toBeDisabled();
});
