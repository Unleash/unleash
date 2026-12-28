import { screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import type { AddonTypeSchema } from 'openapi';
import { CREATE_ADDON } from 'component/providers/AccessProvider/permissions';
import { DEFAULT_DATA } from '../CreateIntegration/CreateIntegration.tsx';
import { IntegrationFormSelector } from './IntegrationFormSelector.tsx';

const server = testServerSetup();

const chatProvider = (
    overrides: Partial<AddonTypeSchema> = {},
): AddonTypeSchema => ({
    name: 'chat',
    displayName: 'Chat',
    description: 'Posts messages to your channels',
    documentationUrl: 'https://example.com',
    events: ['feature-created'],
    parameters: [],
    ...overrides,
});

const sections: AddonTypeSchema['sections'] = [
    { id: 'events', title: 'Events step', fields: ['events'] },
];

const setupApi = ({ flagOn }: { flagOn: boolean }) => {
    testServerRoute(server, '/api/admin/ui-config', {
        flags: { sectionedIntegrationForm: flagOn },
    });
    testServerRoute(server, '/api/admin/projects', { projects: [] });
    testServerRoute(server, '/api/admin/environments', { environments: [] });
    testServerRoute(server, '/api/admin/addons', { addons: [], providers: [] });
};

const renderSelector = (
    provider: AddonTypeSchema,
    saved: { id?: number } = {},
) =>
    render(
        <IntegrationFormSelector
            provider={provider}
            addon={{ ...DEFAULT_DATA, ...saved, provider: provider.name }}
            loading={false}
            editMode={'id' in saved}
            refetchAddons={() => {}}
            deprecated={false}
        />,
        { permissions: [{ permission: CREATE_ADDON }] },
    );

const eventsPicker = () => screen.findByRole('combobox', { name: /Events/ });

const stepTitle = () => screen.findByRole('heading', { name: /Events step/ });

test('should show the old form when the flag is off, even if the provider has sections', async () => {
    setupApi({ flagOn: false });
    renderSelector(chatProvider({ sections }));

    expect(await eventsPicker()).toBeInTheDocument();
    expect(
        screen.queryByRole('heading', { name: /Events step/ }),
    ).not.toBeInTheDocument();
});

test('should show the steps when the flag is on and the provider has sections', async () => {
    setupApi({ flagOn: true });
    renderSelector(chatProvider({ sections }));

    expect(await stepTitle()).toBeInTheDocument();
});

test('should show the old form when the flag is on but the provider has no sections', async () => {
    setupApi({ flagOn: true });
    renderSelector(chatProvider());

    expect(await eventsPicker()).toBeInTheDocument();
    expect(
        screen.queryByRole('heading', { name: /Events step/ }),
    ).not.toBeInTheDocument();
});

test('should open a saved integration on its overview when the provider has sections', async () => {
    setupApi({ flagOn: true });
    renderSelector(chatProvider({ sections }), { id: 1 });

    expect(
        await screen.findByRole('button', { name: 'Edit Events step' }),
    ).toBeVisible();
});
