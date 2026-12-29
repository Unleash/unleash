import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router';
import { expect, test } from 'vitest';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import type { AddonSchema, AddonTypeSchema } from 'openapi';
import {
    CREATE_ADDON,
    DELETE_ADDON,
    UPDATE_ADDON,
} from 'component/providers/AccessProvider/permissions';
import { DEFAULT_DATA } from '../CreateIntegration/CreateIntegration.tsx';
import { CreateSectionedIntegration } from './CreateSectionedIntegration.tsx';
import { EditSectionedIntegration } from './EditSectionedIntegration.tsx';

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
        {
            name: 'url',
            displayName: 'Server URL',
            type: 'url',
            required: false,
            sensitive: true,
        },
        {
            name: 'token',
            displayName: 'Token',
            type: 'text',
            required: false,
            sensitive: true,
        },
    ],
    sections: [
        {
            id: 'channels',
            title: 'Channels',
            fields: ['channel', 'topic', 'url', 'token'],
        },
        { id: 'events', title: 'Events', fields: ['events', 'projects'] },
    ],
});

const setupApi = () => {
    testServerRoute(server, '/api/admin/ui-config', {});
    testServerRoute(server, '/api/admin/projects', {
        projects: [{ id: 'checkout', name: 'Checkout' }],
    });
    testServerRoute(server, '/api/admin/environments', { environments: [] });
    const deleted: string[] = [];
    server.use(
        http.delete('/api/admin/addons/:id', ({ params }) => {
            deleted.push(String(params.id));
            return HttpResponse.json({});
        }),
    );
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
        updated: testServerRoute(server, '/api/admin/addons/1', {}, 'put'),
        deleted,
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

const savedIntegration = (
    values: Pick<AddonSchema, 'id'> & Partial<AddonSchema>,
): AddonSchema => ({ ...DEFAULT_DATA, provider: 'chat', ...values });

const renderSavedIntegration = (
    provider: AddonTypeSchema,
    addon: AddonSchema,
) =>
    render(
        <Routes>
            <Route path='/integrations' element={<h1>Integrations list</h1>} />
            <Route
                path='*'
                element={
                    <EditSectionedIntegration
                        provider={provider}
                        addon={addon}
                        onSaved={() => {}}
                        onDeleted={() => {}}
                    />
                }
            />
        </Routes>,
        {
            route: `/integrations/edit/${addon.id}`,
            permissions: [
                { permission: UPDATE_ADDON },
                { permission: DELETE_ADDON },
            ],
        },
    );

const findField = (name: RegExp) => screen.findByRole('textbox', { name });

const findPicker = (name: RegExp) => screen.findByRole('combobox', { name });

const stepHeader = (name: string) =>
    screen.getByRole('button', { name: new RegExp(`^Step .*${name}`) });

const continueStep = async () => {
    await userEvent.click(
        await screen.findByRole('button', { name: 'Continue' }),
    );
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

const reachReview = async () => {
    await userEvent.type(await findField(/^Channel/), 'general');
    await continueStep();
    await pick(/Events/, 'feature-created');
    await continueStep();
    await findField(/^Description/);
};

const editStep = async (title: string) => {
    await userEvent.click(
        await screen.findByRole('button', { name: `Edit ${title}` }),
    );
};

test('should take the user to the missing required field instead of continuing', async () => {
    setupApi();
    renderNewIntegration(chatProvider());

    await continueStep();

    const channel = screen.getByRole('textbox', { name: /^Channel/ });
    expect(channel).toHaveAccessibleDescription(/Channel is required\./);
    await waitFor(() => expect(channel).toHaveFocus());
    expect(stepHeader('Events')).toBeDisabled();
});

test('should keep the user on the events step when no event is chosen', async () => {
    setupApi();
    renderNewIntegration(chatProvider());
    await userEvent.type(await findField(/^Channel/), 'general');
    await continueStep();

    await continueStep();

    expect(await findPicker(/Events/)).toHaveAccessibleDescription(
        /You must listen to at least one event\./,
    );
    expect(stepHeader('Review and create')).toBeDisabled();
});

test('should continue to the next step when Enter is pressed in a field', async () => {
    setupApi();
    renderNewIntegration(chatProvider());

    await userEvent.type(await findField(/^Channel/), 'general{Enter}');

    expect(await findPicker(/Events/)).toBeVisible();
});

test('should move focus to the step that opens', async () => {
    setupApi();
    renderNewIntegration(chatProvider());
    await userEvent.type(await findField(/^Channel/), 'general');

    await continueStep();

    await waitFor(() => expect(stepHeader('Events')).toHaveFocus());
});

test('should return to the review when continuing from a step reopened after it', async () => {
    setupApi();
    renderNewIntegration(chatProvider());
    await userEvent.type(await findField(/^Channel/), 'general');
    await continueStep();
    await pick(/Events/, 'feature-created');
    await continueStep();
    await findField(/^Description/);
    await userEvent.click(stepHeader('Channels'));

    await continueStep();

    expect(await findField(/^Description/)).toBeVisible();
});

test('should create the integration from the review with the choices made in the steps', async () => {
    const { created } = setupApi();
    renderNewIntegration(chatProvider());
    await userEvent.type(await findField(/^Channel/), 'general');
    await continueStep();
    await pick(/Events/, 'feature-created');
    await continueStep();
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

test('should open the step with a missing required value instead of creating the integration', async () => {
    const { created } = setupApi();
    renderNewIntegration(chatProvider());
    await userEvent.type(await findField(/^Channel/), 'general');
    await continueStep();
    await pick(/Events/, 'feature-created');
    await continueStep();
    await findField(/^Description/);
    await userEvent.click(stepHeader('Channels'));
    await userEvent.clear(await findField(/^Channel/));
    await userEvent.click(stepHeader('Review and create'));
    await findField(/^Description/);

    await createIntegration();

    const channel = await findField(/^Channel/);
    expect(channel).toHaveAccessibleDescription(/Channel is required\./);
    await waitFor(() => expect(channel).toHaveFocus());
    expect(created.requests).toHaveLength(0);
});

test('should send no projects when All projects is chosen after a project', async () => {
    const { created } = setupApi();
    renderNewIntegration(chatProvider());
    await userEvent.type(await findField(/^Channel/), 'general');
    await continueStep();
    await pick(/Events/, 'feature-created');
    await pick(/Projects/, 'Checkout');
    await pick(/Projects/, 'All projects');
    await continueStep();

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
    await continueStep();
    await pick(/Events/, 'feature-created');
    await continueStep();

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
    await continueStep();

    expect(await findPicker(/Events/)).toBeVisible();
    expect(
        screen.queryByRole('combobox', { name: /Projects/ }),
    ).not.toBeInTheDocument();
    await pick(/Events/, 'feature-created');
    await continueStep();
    await createIntegration();

    await waitFor(() => expect(createdInProject.requests).toHaveLength(1));
});

test('should show what was chosen in each finished step, on its header and in the review', async () => {
    setupApi();
    renderNewIntegration(chatProvider());
    await userEvent.type(await findField(/^Channel/), 'general');
    await continueStep();
    await pick(/Events/, 'feature-created');
    await pick(/Projects/, 'Checkout');

    await continueStep();

    expect(stepHeader('Channels')).toHaveAccessibleName(/general$/);
    expect(
        (await screen.findAllByRole('definition')).map(
            (row) => row.textContent,
        ),
    ).toEqual(['general', 'Edit', '1 event · Checkout', 'Edit']);
});

test('should open a step from its row in the review', async () => {
    setupApi();
    renderNewIntegration(chatProvider());
    await reachReview();

    await userEvent.click(
        screen.getByRole('button', { name: 'Edit Channels' }),
    );

    expect(await findField(/^Channel/)).toBeVisible();
});

test('should show a summary only on finished steps that are closed', async () => {
    setupApi();
    renderNewIntegration(chatProvider());
    await userEvent.type(await findField(/^Channel/), 'general');
    await continueStep();

    await userEvent.click(stepHeader('Channels'));

    expect(stepHeader('Channels')).toHaveAccessibleName(/Channels$/);
    expect(stepHeader('Events')).toHaveAccessibleName(/Events$/);
});

test('should save the changed values of a saved integration, keeping an untouched secret', async () => {
    const { updated } = setupApi();
    renderSavedIntegration(
        chatProvider(),
        savedIntegration({
            id: 1,
            parameters: { channel: 'general', token: '*****' },
            events: ['feature-created'],
        }),
    );
    await editStep('Channels');
    await userEvent.clear(await findField(/^Channel/));
    await userEvent.type(await findField(/^Channel/), 'releases');

    await userEvent.click(
        screen.getByRole('button', { name: 'Update integration' }),
    );

    expect(
        await screen.findByRole('heading', { name: 'Integrations list' }),
    ).toBeVisible();
    expect(updated.requests).toMatchObject([
        {
            id: 1,
            parameters: { channel: 'releases', token: '*****' },
            events: ['feature-created'],
        },
    ]);
});

test('should ask for a saved secret again instead of saving when the URL changes', async () => {
    const { updated } = setupApi();
    renderSavedIntegration(
        chatProvider(),
        savedIntegration({
            id: 1,
            parameters: { channel: 'general', url: '*****', token: '*****' },
            events: ['feature-created'],
        }),
    );
    await editStep('Channels');
    await userEvent.clear(await findField(/^Server URL/));
    await userEvent.type(
        await findField(/^Server URL/),
        'https://chat.example.com',
    );

    await userEvent.click(
        screen.getByRole('button', { name: 'Update integration' }),
    );

    const token = await findField(/^Token/);
    expect(token).toHaveAccessibleDescription(/must be re-entered/);
    await waitFor(() => expect(token).toHaveFocus());
    expect(updated.requests).toHaveLength(0);
});

test('should save a saved integration once an event the provider does not offer is removed', async () => {
    const { updated } = setupApi();
    renderSavedIntegration(
        chatProvider(),
        savedIntegration({
            id: 1,
            parameters: { channel: 'general' },
            events: ['feature-created', 'removed-event'],
        }),
    );
    await userEvent.click(
        await screen.findByRole('button', { name: 'Update integration' }),
    );
    expect(await findPicker(/Events/)).toHaveAccessibleDescription(
        /does not support: "removed-event"/,
    );
    expect(updated.requests).toHaveLength(0);

    await pick(/Events/, 'removed-event (not supported)');
    await userEvent.click(
        screen.getByRole('button', { name: 'Update integration' }),
    );

    await waitFor(() =>
        expect(updated.requests).toMatchObject([
            { events: ['feature-created'] },
        ]),
    );
});

test('should stay in the step without saving when Enter is pressed in a field of a saved integration', async () => {
    setupApi();
    renderSavedIntegration(
        chatProvider(),
        savedIntegration({ id: 1, parameters: { channel: 'general' } }),
    );
    await editStep('Channels');

    const isSubmitAllowed = fireEvent.keyDown(await findField(/^Channel/), {
        key: 'Enter',
    });

    expect(isSubmitAllowed).toBe(false);
    expect(
        screen.getByRole('button', { name: /^Channels/, expanded: true }),
    ).toBeInTheDocument();
});

test('should delete a saved integration after the user confirms', async () => {
    const { deleted } = setupApi();
    renderSavedIntegration(chatProvider(), savedIntegration({ id: 1 }));
    await userEvent.click(
        await screen.findByRole('button', { name: 'Delete integration' }),
    );

    await userEvent.click(
        await screen.findByRole('button', { name: "Yes, I'm sure" }),
    );

    expect(
        await screen.findByRole('heading', { name: 'Integrations list' }),
    ).toBeVisible();
    expect(deleted).toEqual(['1']);
});
