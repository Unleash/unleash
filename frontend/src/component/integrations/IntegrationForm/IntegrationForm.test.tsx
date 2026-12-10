import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import type { AddonSchema, AddonTypeSchema } from 'openapi';
import {
    CREATE_ADDON,
    UPDATE_ADDON,
} from 'component/providers/AccessProvider/permissions';
import { DEFAULT_DATA } from '../CreateIntegration/CreateIntegration.tsx';
import { IntegrationForm } from './IntegrationForm.tsx';

const server = testServerSetup();
testServerRoute(server, '/api/admin/projects', { projects: [] });
testServerRoute(server, '/api/admin/environments', { environments: [] });
testServerRoute(server, '/api/admin/ui-config', {});

const webhook: AddonTypeSchema = {
    name: 'webhook',
    displayName: 'Webhook',
    description: 'Calls a URL on events',
    documentationUrl: 'https://example.com',
    parameters: [],
    events: ['feature-created', 'feature-updated'],
};

const github: AddonTypeSchema = {
    name: 'github',
    displayName: 'GitHub',
    description: 'Creates cleanup issues',
    documentationUrl: 'https://example.com',
    parameters: [],
    events: ['feature-completed'],
    fixedEvents: true,
    environmentIndependent: true,
};

const datadog: AddonTypeSchema = {
    name: 'datadog',
    displayName: 'Datadog',
    description: 'Sends events to Datadog',
    documentationUrl: 'https://example.com',
    parameters: [
        {
            name: 'url',
            displayName: 'Datadog Events URL',
            type: 'url',
            required: false,
            sensitive: false,
        },
        {
            name: 'apiKey',
            displayName: 'Datadog API key',
            type: 'text',
            required: true,
            sensitive: true,
        },
    ],
    events: ['feature-created'],
};

const renderForm = (
    provider: AddonTypeSchema,
    {
        editMode = false,
        addon = {},
    }: { editMode?: boolean; addon?: Partial<AddonSchema> } = {},
) =>
    render(
        <IntegrationForm
            editMode={editMode}
            provider={provider}
            addon={{ ...DEFAULT_DATA, provider: provider.name, ...addon }}
            fetch={() => {}}
        />,
        {
            permissions: [
                { permission: CREATE_ADDON },
                { permission: UPDATE_ADDON },
            ],
        },
    );

test('should let the user pick events and environments by default', () => {
    renderForm(webhook);

    expect(screen.getByTestId('select-event-input')).toBeInTheDocument();
    expect(screen.getByTestId('select-environment-input')).toBeInTheDocument();
});

test('should hide both pickers when the provider fixes the events and is environment independent', () => {
    renderForm(github);

    expect(screen.queryByTestId('select-event-input')).not.toBeInTheDocument();
    expect(
        screen.queryByTestId('select-environment-input'),
    ).not.toBeInTheDocument();
});

test('should replace stored events and environments when the provider fixes them', async () => {
    const { requests } = testServerRoute(
        server,
        '/api/admin/addons/1',
        {},
        'put',
    );
    renderForm(github, {
        editMode: true,
        addon: {
            id: 1,
            events: ['feature-created'],
            environments: ['production'],
        },
    });

    await userEvent.click(screen.getByRole('button', { name: 'Update' }));

    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]).toMatchObject({
        events: ['feature-completed'],
        environments: [],
    });
});

test('should make the user remove events the provider does not offer before updating', async () => {
    const { requests } = testServerRoute(
        server,
        '/api/admin/addons/1',
        {},
        'put',
    );
    renderForm(webhook, {
        editMode: true,
        addon: { id: 1, events: ['feature-created', 'removed-event'] },
    });

    expect(
        screen.getByText(
            'This integration does not support: "removed-event". Remove it to save.',
        ),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Update' }));
    expect(requests).toHaveLength(0);

    await userEvent.click(
        within(screen.getByTestId('select-event-input')).getByRole('combobox'),
    );
    await userEvent.click(
        screen.getByRole('option', {
            name: 'removed-event (not supported)',
        }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Update' }));

    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]).toMatchObject({ events: ['feature-created'] });
});

test('should make the user re-enter a masked secret when the URL changes', async () => {
    const { requests } = testServerRoute(
        server,
        '/api/admin/addons/1',
        {},
        'put',
    );
    renderForm(datadog, {
        editMode: true,
        addon: {
            id: 1,
            events: ['feature-created'],
            parameters: {
                url: 'https://api.datadoghq.com/api/v1/events',
                apiKey: '*****',
            },
        },
    });

    const urlInput = screen.getByRole('textbox', {
        name: /Datadog Events URL/,
    });
    await userEvent.clear(urlInput);
    await userEvent.type(urlInput, 'https://api.datadoghq.eu/api/v1/events');
    await userEvent.click(screen.getByRole('button', { name: 'Update' }));

    expect(
        screen.getByText(
            'The saved value must be re-entered when the URL changes.',
        ),
    ).toBeInTheDocument();
    expect(requests).toHaveLength(0);

    const apiKeyInput = screen.getByRole('textbox', {
        name: /Datadog API key/,
    });
    await userEvent.clear(apiKeyInput);
    await userEvent.type(apiKeyInput, 'new-key');
    await userEvent.click(screen.getByRole('button', { name: 'Update' }));

    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]).toMatchObject({
        parameters: {
            url: 'https://api.datadoghq.eu/api/v1/events',
            apiKey: 'new-key',
        },
    });
});
