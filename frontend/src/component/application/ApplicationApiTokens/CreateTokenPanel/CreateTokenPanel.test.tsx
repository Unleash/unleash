import { expect, test, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse, delay } from 'msw';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import { ADMIN } from '@server/types/permissions';
import { CreateTokenPanel } from './CreateTokenPanel.tsx';

const server = testServerSetup();

const setup = () => {
    testServerRoute(server, '/api/admin/ui-config', {
        resourceLimits: { apiTokens: 10 },
    });
    testServerRoute(server, '/api/admin/api-tokens', { tokens: [] });
    testServerRoute(server, '/api/admin/projects', { projects: [] });
    testServerRoute(server, '/api/admin/metrics/applications/checkout/flags', {
        flags: [],
        total: 0,
        limit: 100,
        offset: 0,
    });
    testServerRoute(server, '/api/admin/environments', {
        environments: [
            { name: 'production', enabled: true, sortOrder: 1 },
            { name: 'development', enabled: true, sortOrder: 2 },
            { name: 'old', enabled: false, sortOrder: 3 },
        ],
    });
    return testServerRoute(
        server,
        '/api/admin/api-tokens',
        { secret: '*:development.created-secret' },
        'post',
        201,
    );
};

const open = async (onClose = () => {}) => {
    render(<CreateTokenPanel appName='checkout' onClose={onClose} />, {
        permissions: [{ permission: ADMIN }],
    });
    return screen.findByLabelText('Token name');
};

test('suggests a name, links the token and shows its secret until Done', async () => {
    const { requests } = setup();
    const onClose = vi.fn();
    const name = await open(onClose);

    await waitFor(() => expect(name).toHaveValue('checkout-production'));
    expect(screen.queryByRole('radio', { name: 'old' })).toBeNull();
    await userEvent.click(screen.getByRole('radio', { name: 'development' }));
    expect(name).toHaveValue('checkout-development');

    await userEvent.click(
        screen.getByRole('checkbox', {
            name: /All current and future projects/,
        }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Create token' }));

    await screen.findByText('Token created');
    screen.getByText('*:development.created-secret');
    screen.getByText(/Copy it now/);
    screen.getByText(/appName: 'checkout'/);
    screen.getByText(/checkout asks for a flag this token doesn't cover/);
    expect(requests).toEqual([
        {
            appName: 'checkout',
            tokenName: 'checkout-development',
            environment: 'development',
            type: 'CLIENT',
            projects: ['*'],
        },
    ]);

    await userEvent.click(screen.getByRole('button', { name: 'Done' }));

    expect(onClose).toHaveBeenCalledOnce();
});

test('asks for a project instead of defaulting to all projects', async () => {
    const { requests } = setup();
    await open();

    expect(
        screen.getByRole('checkbox', {
            name: /All current and future projects/,
        }),
    ).not.toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: 'Create token' }));

    await screen.findByText('At least one project is required');
    expect(requests).toEqual([]);
});

test('falls back to projects from unexpired tokens when no usage was observed', async () => {
    const { requests } = setup();
    testServerRoute(server, '/api/admin/projects', {
        projects: [
            { id: 'dx', name: 'DX' },
            { id: 'eg', name: 'EG' },
            { id: 'sa', name: 'SA' },
        ],
    });
    const linked = (tokenName: string, projects: string[], extra = {}) => ({
        tokenName,
        type: 'backend',
        environment: 'production',
        projects,
        createdAt: '2026-11-17T10:00:00.000Z',
        ...extra,
    });
    testServerRoute(server, '/api/admin/api-tokens', {
        tokens: [
            linked('one', ['dx']),
            linked('two', ['eg', 'dx']),
            linked('old', ['sa'], { expiresAt: '2020-01-01T00:00:00.000Z' }),
        ],
    });
    await open();

    await screen.findByRole('button', { name: 'DX' });
    screen.getByRole('button', { name: 'EG' });
    expect(screen.queryByRole('button', { name: 'SA' })).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Create token' }));

    await screen.findByText('Token created');
    expect(requests).toMatchObject([{ projects: ['dx', 'eg'] }]);
});

test('preselects the projects the application was seen using in the chosen environment', async () => {
    setup();
    testServerRoute(server, '/api/admin/projects', {
        projects: [
            { id: 'dx', name: 'DX' },
            { id: 'eg', name: 'EG' },
            { id: 'sa', name: 'SA' },
        ],
    });
    testServerRoute(server, '/api/admin/api-tokens', {
        tokens: [
            {
                tokenName: 'one',
                type: 'backend',
                environment: 'production',
                projects: ['sa'],
                createdAt: '2026-11-17T10:00:00.000Z',
            },
        ],
    });
    const flagsIn: Record<string, string[]> = {
        production: ['dx', 'eg', 'dx'],
        development: ['eg'],
    };
    server.use(
        http.get(
            '/api/admin/metrics/applications/checkout/flags',
            ({ request }) => {
                const environment =
                    new URL(request.url).searchParams.get('environment') ?? '';
                const flags = flagsIn[environment].map((project, index) => ({
                    name: `flag-${index}`,
                    project,
                }));
                return HttpResponse.json({
                    flags,
                    total: flags.length,
                    limit: 100,
                    offset: 0,
                });
            },
        ),
    );
    await open();

    await screen.findByText(
        /Projects this app used in Production in the last 24 h/,
    );
    screen.getByRole('button', { name: 'DX' });
    screen.getByRole('button', { name: 'EG' });
    expect(screen.queryByRole('button', { name: 'SA' })).toBeNull();

    await userEvent.click(screen.getByRole('radio', { name: 'development' }));

    await screen.findByText(/Projects this app used in Development/);
    screen.getByRole('button', { name: 'EG' });
    expect(screen.queryByRole('button', { name: 'DX' })).toBeNull();
});

const observed = (projects: string[]) => {
    const flags = projects.map((project, index) => ({
        name: `flag-${index}`,
        project,
    }));
    testServerRoute(server, '/api/admin/metrics/applications/checkout/flags', {
        flags,
        total: flags.length,
        limit: 100,
        offset: 0,
    });
};

test('warns before creating a token that leaves out a project the application was seen using', async () => {
    const { requests } = setup();
    testServerRoute(server, '/api/admin/projects', {
        projects: [
            { id: 'dx', name: 'DX' },
            { id: 'eg', name: 'EG' },
        ],
    });
    observed(['dx', 'eg', 'eg']);
    await open();
    await userEvent.click(await screen.findByRole('button', { name: 'EG' }));
    await userEvent.keyboard('{Backspace}');
    await userEvent.click(screen.getByRole('button', { name: 'Create token' }));

    const warning = await screen.findByRole('alert');
    expect(warning.textContent).toContain(
        'checkout evaluated flags from EG in Production',
    );
    expect(warning.textContent).toContain('evaluate to false without an error');
    expect(requests).toEqual([]);

    await userEvent.click(
        screen.getByRole('button', { name: 'Create without it' }),
    );

    await screen.findByText('Token created');
    expect(requests).toMatchObject([{ projects: ['dx'] }]);
});

test('asks again after the environment changes', async () => {
    const { requests } = setup();
    testServerRoute(server, '/api/admin/projects', {
        projects: [
            { id: 'dx', name: 'DX' },
            { id: 'eg', name: 'EG' },
        ],
    });
    observed(['dx', 'eg']);
    await open();
    await userEvent.click(await screen.findByRole('button', { name: 'EG' }));
    await userEvent.keyboard('{Backspace}');
    await userEvent.click(screen.getByRole('button', { name: 'Create token' }));
    await screen.findByRole('alert');

    await userEvent.click(screen.getByRole('radio', { name: 'development' }));

    expect(screen.queryByRole('alert')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Create token' }));

    await screen.findByRole('alert');
    expect(requests).toEqual([]);
});

test('adds the projects left out when asked to', async () => {
    const { requests } = setup();
    testServerRoute(server, '/api/admin/projects', {
        projects: [
            { id: 'dx', name: 'DX' },
            { id: 'eg', name: 'EG' },
        ],
    });
    observed(['dx', 'eg']);
    await open();
    await userEvent.click(await screen.findByRole('button', { name: 'EG' }));
    await userEvent.keyboard('{Backspace}');
    await userEvent.click(screen.getByRole('button', { name: 'Create token' }));
    await userEvent.click(
        await screen.findByRole('button', { name: 'Add it' }),
    );

    expect(screen.queryByRole('alert')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Create token' }));

    await screen.findByText('Token created');
    expect(requests).toMatchObject([{ projects: ['dx', 'eg'] }]);
});

test('brings the picked projects back when all projects is unticked', async () => {
    setup();
    testServerRoute(server, '/api/admin/projects', {
        projects: [{ id: 'dx', name: 'DX' }],
    });
    testServerRoute(server, '/api/admin/api-tokens', {
        tokens: [
            {
                tokenName: 'one',
                type: 'backend',
                environment: 'production',
                projects: ['dx'],
                createdAt: '2026-11-17T10:00:00.000Z',
            },
        ],
    });
    await open();
    const all = screen.getByRole('checkbox', {
        name: /All current and future projects/,
    });

    await screen.findByRole('button', { name: 'DX' });
    await userEvent.click(all);
    expect(screen.queryByRole('button', { name: 'DX' })).toBeNull();
    expect(screen.getByRole('combobox')).toBeDisabled();
    await userEvent.click(all);

    screen.getByRole('button', { name: 'DX' });
});

test('keeps the chosen projects when the token type changes', async () => {
    const { requests } = setup();
    await open();

    await userEvent.click(
        screen.getByRole('checkbox', {
            name: /All current and future projects/,
        }),
    );
    await userEvent.click(screen.getByRole('radio', { name: /Frontend SDK/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Create token' }));

    await screen.findByText('Token created');
    expect(requests).toMatchObject([{ type: 'FRONTEND', projects: ['*'] }]);
});

test('keeps a name the user typed when the environment changes', async () => {
    setup();
    const name = await open();

    await waitFor(() => expect(name).toHaveValue('checkout-production'));
    await userEvent.clear(name);
    await userEvent.type(name, 'checkout-api');
    await userEvent.click(screen.getByRole('radio', { name: 'development' }));

    expect(name).toHaveValue('checkout-api');
});

test('keeps the chosen environment when the token type changes', async () => {
    setup();
    const name = await open();

    await waitFor(() => expect(name).toHaveValue('checkout-production'));
    await userEvent.click(screen.getByRole('radio', { name: 'development' }));
    await userEvent.click(screen.getByRole('radio', { name: /Frontend SDK/ }));

    expect(screen.getByRole('radio', { name: 'development' })).toBeChecked();
    expect(name).toHaveValue('checkout-development');
});

test('stays open while the token is being created, so its secret is not lost', async () => {
    setup();
    server.use(
        http.post('/api/admin/api-tokens', async () => {
            await delay(200);
            return HttpResponse.json(
                { secret: '*:production.slow' },
                { status: 201 },
            );
        }),
    );
    const onClose = vi.fn();
    await open(onClose);
    await userEvent.click(
        screen.getByRole('checkbox', {
            name: /All current and future projects/,
        }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Create token' }));
    await userEvent.click(screen.getByTestId('CloseIcon'));

    await screen.findByText('*:production.slow');
    expect(onClose).not.toHaveBeenCalled();
});
