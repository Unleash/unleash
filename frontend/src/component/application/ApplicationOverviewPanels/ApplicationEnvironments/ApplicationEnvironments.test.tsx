import { expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import type { ApiTokenSchema } from 'openapi';
import { ADMIN } from '@server/types/permissions';
import type { IApplicationEnvironment } from '../buildApplicationEnvironments.ts';
import { ApplicationEnvironments } from './ApplicationEnvironments.tsx';

const server = testServerSetup();

const token = (
    tokenName: string,
    extra: Partial<ApiTokenSchema> = {},
): ApiTokenSchema => ({
    tokenName,
    type: 'backend',
    projects: ['dx'],
    createdAt: '2026-11-17T10:00:00.000Z',
    ...extra,
});

const environment = (
    name: string,
    extra: Partial<IApplicationEnvironment> = {},
): IApplicationEnvironment => ({
    name,
    enabled: true,
    instanceCount: 0,
    lastSeen: null,
    sdks: [],
    evaluations: 0,
    tokens: [],
    linked: false,
    linkedProjects: [],
    observedProjects: [],
    ...extra,
});

const renderEnvironments = (
    environments: IApplicationEnvironment[],
    allTokensVisible = true,
) => {
    // the Create token button checks the token limit
    testServerRoute(server, '/api/admin/ui-config', {
        resourceLimits: { apiTokens: 10 },
    });
    testServerRoute(server, '/api/admin/api-tokens', { tokens: [] });
    const onCreateToken = vi.fn();
    render(
        <ApplicationEnvironments
            environments={environments}
            allTokensVisible={allTokensVisible}
            tokensPath='/applications/checkout/tokens'
            onCreateToken={onCreateToken}
        />,
        { permissions: [{ permission: ADMIN }] },
    );
    return onCreateToken;
};

const row = (name: string) =>
    screen.getByRole('row', { name: new RegExp(`^${name}`) });

const click = async (button: HTMLElement) => {
    await waitFor(() => expect(button).not.toHaveAttribute('aria-disabled'));
    await userEvent.click(button);
};

test('lists the environments the application uses, with what runs there', () => {
    renderEnvironments([
        environment('production', {
            instanceCount: 8,
            lastSeen: new Date().toISOString(),
            sdks: ['unleash-client-node:6.2.0'],
            evaluations: 1500,
            tokens: [token('checkout-production'), token('checkout-old')],
            linked: true,
            linkedProjects: ['dx', 'eg'],
        }),
        environment('staging', {
            tokens: [token('checkout-staging')],
            linked: true,
            linkedProjects: ['*'],
        }),
        environment('development', {
            instanceCount: 3,
            lastSeen: '2026-11-25T10:00:00.000Z',
        }),
    ]);

    screen.getByText(/Connected in 2 environments · 11 instances · last seen/);
    const production = row('Production');
    within(production).getByText('1.5K');
    expect(production).toHaveTextContent('8');
    within(production).getByText('unleash-client-node:6.2.0');
    within(production).getByText('dx +1');
    expect(
        within(production).getByRole('link', {
            name: '2 tokens in Production',
        }),
    ).toHaveAttribute('href', '/applications/checkout/tokens');
    const staging = row('Staging');
    within(staging).getByText('No instances');
    within(staging).getByText('Not seen');
    within(staging).getByText('All projects');
    within(staging).getByText('No evaluations');
});

test('lists an environment that only reports evaluations', () => {
    renderEnvironments([
        environment('production', { evaluations: 500 }),
        environment('staging'),
    ]);

    within(row('Production')).getByText('500');
    screen.getByText('No instances reporting');
    screen.getByText('Not used in 1 other environment');
});

test('offers a token where an environment reports without one', async () => {
    const onCreateToken = renderEnvironments([
        environment('development', {
            instanceCount: 3,
            observedProjects: ['mobile'],
        }),
    ]);

    const development = row('Development');
    within(development).getByText('mobile');
    await click(
        within(development).getByRole('button', {
            name: 'Create token in Development',
        }),
    );

    expect(onCreateToken).toHaveBeenCalledWith('development');
});

test('keeps the environments the application does not use to one line', async () => {
    const onCreateToken = renderEnvironments([
        environment('production', { instanceCount: 8 }),
        environment('staging'),
        environment('development'),
        environment('retired', { enabled: false }),
    ]);

    expect(screen.getAllByRole('row')).toHaveLength(2);
    screen.getByText('Not used in 2 other environments');
    await click(
        screen.getByRole('button', { name: 'Create token in Staging' }),
    );

    expect(onCreateToken).toHaveBeenCalledWith('staging');
});

test('claims nothing about tokens when not all of them are visible', () => {
    renderEnvironments(
        [
            environment('production', { instanceCount: 8 }),
            environment('staging'),
        ],
        false,
    );

    const production = row('Production');
    within(production).getByText('None shown');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByText(/Not used in/)).not.toBeInTheDocument();
});

test('invites to connect an application that nothing reports for', async () => {
    const onCreateToken = renderEnvironments([environment('staging')]);

    screen.getByRole('heading', {
        name: 'Connect this application to an environment',
    });
    screen.getByText('Not connected');
    expect(
        screen.getAllByRole('listitem').map((step) => step.textContent),
    ).toEqual([
        '1Choose environment',
        '2Add the token to your SDK',
        '3See it connect here',
    ]);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    await click(screen.getByRole('button', { name: 'Connect an environment' }));

    expect(onCreateToken).toHaveBeenCalledWith('staging');
});
