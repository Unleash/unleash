import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { expect, test } from 'vitest';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import type { AddonTypeSchema } from 'openapi';
import { CREATE_ADDON } from 'component/providers/AccessProvider/permissions';
import { DEFAULT_DATA } from '../CreateIntegration/CreateIntegration.tsx';
import { CreateSectionedIntegration } from './CreateSectionedIntegration.tsx';

const server = testServerSetup();

const chatProvider = (): AddonTypeSchema => ({
    name: 'chat',
    displayName: 'Chat',
    description: 'Posts messages to your channels',
    documentationUrl: 'https://example.com',
    events: ['feature-created', 'feature-archived'],
    parameters: [
        {
            name: 'channel',
            displayName: 'Channel',
            description: 'The channel to post to',
            type: 'text',
            required: true,
            sensitive: false,
        },
        {
            name: 'topic',
            displayName: 'Topic',
            type: 'text',
            required: false,
            sensitive: false,
        },
    ],
    sections: [
        { id: 'channels', title: 'Channels', fields: ['channel', 'topic'] },
        { id: 'events', title: 'Events', fields: ['events', 'projects'] },
    ],
});

const setupApi = () => {
    testServerRoute(server, '/api/admin/ui-config', {});
    testServerRoute(server, '/api/admin/projects', {
        projects: [{ id: 'checkout', name: 'Checkout' }],
    });
    testServerRoute(server, '/api/admin/environments', { environments: [] });
    return {
        created: testServerRoute(
            server,
            '/api/admin/addons',
            { id: 1 },
            'post',
        ),
        createdInProject: testServerRoute(
            server,
            '/api/admin/projects/checkout/addons',
            { id: 1 },
            'post',
        ),
    };
};

const renderNewIntegration = (
    provider: AddonTypeSchema,
    { route = '/', path = '*' } = {},
) =>
    render(
        <Routes>
            <Route
                path={path}
                element={
                    <CreateSectionedIntegration
                        provider={provider}
                        addon={{ ...DEFAULT_DATA, provider: provider.name }}
                        onSaved={() => {}}
                    />
                }
            />
        </Routes>,
        { route, permissions: [{ permission: CREATE_ADDON }] },
    );

const findField = (name: RegExp) => screen.findByRole('textbox', { name });

const findPicker = (name: RegExp) => screen.findByRole('combobox', { name });

const stepHeader = (name: string) => screen.getByRole('button', { name });

const openStep = async (name: string) => {
    await userEvent.click(stepHeader(name));
};

const pick = async (picker: RegExp, option: string) => {
    await userEvent.click(await findPicker(picker));
    await userEvent.click(await screen.findByRole('option', { name: option }));
    await userEvent.keyboard('{Escape}');
};

const createIntegration = async () => {
    await userEvent.click(
        screen.getByRole('button', { name: 'Create integration' }),
    );
};

test('should open the step with a missing required value instead of creating the integration', async () => {
    const { created } = setupApi();
    renderNewIntegration(chatProvider());
    await findField(/^Channel/);
    await openStep('Events');
    await pick(/Events/, 'feature-created');

    await createIntegration();

    await waitFor(() =>
        expect(stepHeader('Channels')).toHaveAttribute('aria-expanded', 'true'),
    );
    expect(await findField(/^Channel/)).toHaveAccessibleDescription(
        /Channel is required\./,
    );
    expect(created.requests).toHaveLength(0);
});

test('should open the events step instead of creating the integration when no event is chosen', async () => {
    const { created } = setupApi();
    renderNewIntegration(chatProvider());
    await userEvent.type(await findField(/^Channel/), 'general');

    await createIntegration();

    expect(await findPicker(/Events/)).toHaveAccessibleDescription(
        /You must listen to at least one event\./,
    );
    expect(created.requests).toHaveLength(0);
});

test('should create the integration with the choices made in the steps', async () => {
    const { created } = setupApi();
    renderNewIntegration(chatProvider());
    await userEvent.type(await findField(/^Channel/), 'general');
    await openStep('Events');
    await pick(/Events/, 'feature-created');
    await openStep('Review and create');
    await userEvent.type(
        await findField(/^Description/),
        'For the checkout team',
    );
    await userEvent.click(
        screen.getByRole('switch', { name: 'Enable the integration' }),
    );

    await createIntegration();

    await waitFor(() =>
        expect(created.requests).toMatchObject([
            {
                provider: 'chat',
                description: 'For the checkout team',
                enabled: false,
                events: ['feature-created'],
                parameters: { channel: 'general' },
            },
        ]),
    );
});

test('should send no projects when All projects is chosen after a project', async () => {
    const { created } = setupApi();
    renderNewIntegration(chatProvider());
    await userEvent.type(await findField(/^Channel/), 'general');
    await openStep('Events');
    await pick(/Events/, 'feature-created');
    await pick(/Projects/, 'Checkout');
    await pick(/Projects/, 'All projects');

    await createIntegration();

    await waitFor(() =>
        expect(created.requests).toMatchObject([{ projects: [] }]),
    );
});

test('should leave an emptied field out of the request', async () => {
    const { created } = setupApi();
    renderNewIntegration(chatProvider());
    await userEvent.type(await findField(/^Channel/), 'general');
    await userEvent.type(await findField(/^Topic/), 'releases');
    await userEvent.clear(await findField(/^Topic/));
    await openStep('Events');
    await pick(/Events/, 'feature-created');

    await createIntegration();

    await waitFor(() => expect(created.requests).toHaveLength(1));
    expect(created.requests[0]).toHaveProperty('parameters', {
        channel: 'general',
    });
});

test('should not offer a project picker inside a project, and save to the project', async () => {
    const { createdInProject } = setupApi();
    renderNewIntegration(chatProvider(), {
        route: '/projects/checkout/settings/integrations/create/chat',
        path: '/projects/:projectId/*',
    });
    await userEvent.type(await findField(/^Channel/), 'general');
    await openStep('Events');

    expect(await findPicker(/Events/)).toBeVisible();
    expect(
        screen.queryByRole('combobox', { name: /Projects/ }),
    ).not.toBeInTheDocument();
    await pick(/Events/, 'feature-created');
    await createIntegration();

    await waitFor(() => expect(createdInProject.requests).toHaveLength(1));
});
