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
    used: true,
    instanceCount: 0,
    lastSeen: null,
    sdks: [],
    evaluations: 0,
    tokens: [],
    linked: false,
    linkedProjects: [],
    ...extra,
});

const renderEnvironments = (
    environments: IApplicationEnvironment[],
    {
        allTokensVisible = true,
        evaluationsKnown = true,
        observedProjects = new Map<string, string[]>(),
    } = {},
) => {
    // the Create token button checks the token limit
    testServerRoute(server, '/api/admin/ui-config', {
        resourceLimits: { apiTokens: 10 },
    });
    testServerRoute(server, '/api/admin/api-tokens', { tokens: [] });
    testServerRoute(server, '/api/admin/projects', {
        projects: [{ id: 'dx', name: 'Developer Experience' }],
    });
    const onCreateToken = vi.fn();
    render(
        <ApplicationEnvironments
            environments={environments}
            observedProjects={observedProjects}
            allTokensVisible={allTokensVisible}
            evaluationsKnown={evaluationsKnown}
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
            sdks: ['unleash-client-node:6.2.0', 'unleash-client-java:9.1.0'],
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
    ]);

    const production = row('Production');
    expect(production).toHaveTextContent('8');
    within(production).getByText('1.5K');
    expect(within(production).getByText('dx +1')).toHaveAttribute(
        'title',
        'dx, eg',
    );
    expect(
        within(production).getByText('unleash-client-node:6.2.0 +1'),
    ).toHaveAttribute(
        'title',
        'unleash-client-node:6.2.0, unleash-client-java:9.1.0',
    );
    expect(
        within(production).getByRole('link', {
            name: '2 tokens in Production',
        }),
    ).toHaveAttribute('href', '/applications/checkout/tokens');
    const staging = row('Staging');
    within(staging).getByText('No instances');
    within(staging).getByText('Not seen');
    within(staging).getByText('No SDK reported');
    within(staging).getByText('All projects');
    within(staging).getByText('No evaluations');
});

test('offers a token where an environment reports without one', async () => {
    const onCreateToken = renderEnvironments([
        environment('development', { instanceCount: 3 }),
    ]);

    const development = row('Development');
    within(development).getByText('No projects');
    within(development).getByRole('img', {
        name: /^Runs on a token that is not directly linked to this application\. Unleash can't warn you when that token expires/,
    });
    await click(
        within(development).getByRole('button', {
            name: 'Create token in Development',
        }),
    );

    expect(onCreateToken).toHaveBeenCalledWith('development');
});

test('tips that a linked token has not been used yet while instances still report', () => {
    renderEnvironments([
        environment('development', {
            instanceCount: 3,
            tokens: [token('new')],
            linked: true,
        }),
        environment('production', {
            instanceCount: 3,
            tokens: [
                token('new'),
                token('used', { seenAt: '2026-12-30T10:00:00.000Z' }),
            ],
            linked: true,
        }),
        environment('staging', { tokens: [token('new')], linked: true }),
    ]);

    const development = row('Development');
    within(development).getByRole('img', {
        name: /^A linked token exists here but has not been used yet/,
    });
    expect(within(row('Production')).queryByRole('img')).toBeNull();
    expect(within(row('Staging')).queryByRole('img')).toBeNull();
});

test('ignores an expired token when telling whether a linked token is in use', () => {
    renderEnvironments([
        environment('development', {
            instanceCount: 3,
            tokens: [
                token('old', {
                    seenAt: '2026-11-30T10:00:00.000Z',
                    expiresAt: '2026-12-01T10:00:00.000Z',
                }),
                token('new'),
            ],
            linked: true,
        }),
        environment('production', {
            instanceCount: 3,
            tokens: [token('old', { expiresAt: '2026-12-01T10:00:00.000Z' })],
        }),
    ]);

    within(row('Development')).getByRole('img', {
        name: /^A linked token exists here but has not been used yet/,
    });
    expect(within(row('Production')).queryByRole('img')).toBeNull();
});

test('names the projects seen in use where no linked token names any', async () => {
    renderEnvironments([environment('development', { instanceCount: 3 })], {
        observedProjects: new Map([['development', ['dx', 'eg']]]),
    });

    const development = row('Development');
    within(development).getByText(/Observed:/);
    expect(
        await within(development).findByText('Developer Experience +1'),
    ).toHaveAttribute('title', 'Developer Experience, eg');
});

test('offers no token in a disabled environment', () => {
    renderEnvironments([
        environment('retired', { enabled: false, instanceCount: 1 }),
    ]);

    const retired = row('Retired');
    within(retired).getByText('No tokens');
    expect(within(retired).queryByRole('button')).not.toBeInTheDocument();
});

test('leaves out the environments the application does not use, and offers a token in the first of them', async () => {
    const onCreateToken = renderEnvironments([
        environment('production', {
            instanceCount: 8,
            tokens: [token('checkout-production')],
        }),
        environment('staging', { used: false }),
        environment('development', { used: false }),
        environment('retired', { used: false, enabled: false }),
    ]);

    expect(screen.getAllByRole('row')).toHaveLength(2);
    screen.getByText('Connected');
    screen.getByText(/1 of 4 environments · 8 instances/);
    await click(screen.getByRole('button', { name: 'Create token' }));

    expect(onCreateToken).toHaveBeenCalledWith('staging');
});

test('claims nothing about tokens when not all of them are visible', () => {
    renderEnvironments(
        [
            environment('production', { instanceCount: 8 }),
            environment('staging', { used: false }),
        ],
        { allTokensVisible: false },
    );

    const production = row('Production');
    within(production).getByText('None shown');
    expect(within(production).queryByRole('button')).not.toBeInTheDocument();
});

test('does not read failed evaluations as none', () => {
    renderEnvironments([environment('production', { instanceCount: 8 })], {
        evaluationsKnown: false,
    });

    within(row('Production')).getByText('Unknown');
});

test('invites to connect an application that nothing reports for', async () => {
    const onCreateToken = renderEnvironments([
        environment('staging', { used: false }),
    ]);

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

test('offers no token to a viewer who cannot see them all', () => {
    renderEnvironments([environment('staging', { used: false })], {
        allTokensVisible: false,
    });

    screen.getByRole('heading', {
        name: 'Connect this application to an environment',
    });
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByText(/Pick the environment/)).not.toBeInTheDocument();
});

test('says nothing about an idle application when the evaluations failed to load', () => {
    renderEnvironments([environment('staging', { used: false })], {
        evaluationsKnown: false,
    });

    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
});
