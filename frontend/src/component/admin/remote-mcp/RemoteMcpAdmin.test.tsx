import { describe, expect, test } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import ToastRenderer from 'component/common/ToastRenderer/ToastRenderer';
import { RemoteMcpAdmin } from './RemoteMcpAdmin.tsx';

const server = testServerSetup();

const setupApi = ({
    enabled,
    feedbackOptIn,
    postStatus = 204,
    flags,
}: {
    enabled: boolean;
    feedbackOptIn?: boolean;
    postStatus?: number;
    flags?: Record<string, boolean>;
}) => {
    testServerRoute(server, '/api/admin/ui-config', {
        environment: 'Enterprise',
        versionInfo: { current: { enterprise: 'version' } },
        unleashUrl: 'https://unleash.example.com',
        flags,
    });
    testServerRoute(server, '/api/admin/remote-mcp/settings', {
        enabled,
        feedbackOptIn,
    });
    return testServerRoute(
        server,
        '/api/admin/remote-mcp/settings',
        postStatus === 204 ? {} : { message: 'Internal server error' },
        'post',
        postStatus,
    );
};

const renderPage = () =>
    render(
        <>
            <ToastRenderer />
            <RemoteMcpAdmin />
        </>,
        { permissions: [{ permission: 'ADMIN' }] },
    );

const serverSwitchName = 'Enable Remote MCP Server for this instance';
const feedbackSwitchName =
    'Send feedback from the Remote MCP Server to Unleash';

const findServerSwitch = () =>
    screen.findByRole('switch', { name: serverSwitchName });
const getServerSwitch = () =>
    screen.getByRole('switch', { name: serverSwitchName });
const getFeedbackSwitch = () =>
    screen.getByRole('switch', { name: feedbackSwitchName });
const getSaveButton = () => screen.getByRole('button', { name: 'Save' });
const getCancelButton = () => screen.getByRole('button', { name: 'Cancel' });

describe('RemoteMcpAdmin', () => {
    test('shows the page with the MCP endpoint on the Enterprise plan', async () => {
        setupApi({ enabled: false });

        renderPage();

        expect(
            await screen.findByText('Remote MCP Server'),
        ).toBeInTheDocument();
        expect(
            screen.getByText('https://unleash.example.com/api/admin/mcp'),
        ).toBeInTheDocument();
    });

    test.each([
        {
            plan: 'Pro',
            uiConfig: {
                environment: 'Pro',
                versionInfo: { current: { enterprise: 'version' } },
            },
        },
        {
            plan: 'OSS',
            uiConfig: { versionInfo: { current: { oss: 'version' } } },
        },
    ])('shows an upgrade prompt instead of the page on $plan', async ({
        uiConfig,
    }) => {
        testServerRoute(server, '/api/admin/ui-config', uiConfig);

        renderPage();

        expect(
            await screen.findByText('Enterprise feature'),
        ).toBeInTheDocument();
        expect(screen.queryByText('Remote MCP Server')).not.toBeInTheDocument();
        expect(
            screen.getByRole('link', { name: 'Read about Remote MCP server' }),
        ).toBeInTheDocument();
    });

    test('shows both toggles as enabled when the server has them enabled', async () => {
        setupApi({ enabled: true, feedbackOptIn: true });

        renderPage();

        expect(await findServerSwitch()).toBeChecked();
        expect(getFeedbackSwitch()).toBeChecked();
    });

    test('shows the feedback toggle as enabled when the server has no saved value', async () => {
        setupApi({ enabled: true });

        renderPage();

        expect(await findServerSwitch()).toBeChecked();
        expect(getFeedbackSwitch()).toBeChecked();
        expect(getSaveButton()).toBeDisabled();
    });

    test('changing only the feedback toggle marks the page dirty without saving', async () => {
        const { requests } = setupApi({ enabled: true });

        renderPage();

        expect(await findServerSwitch()).toBeChecked();
        expect(getFeedbackSwitch()).toBeEnabled();
        expect(getSaveButton()).toBeDisabled();

        await userEvent.click(getFeedbackSwitch());

        expect(getFeedbackSwitch()).not.toBeChecked();
        expect(getSaveButton()).toBeEnabled();
        expect(getCancelButton()).toBeEnabled();
        expect(requests).toEqual([]);
    });

    test('a changed toggle is not saved until Save is clicked', async () => {
        const { requests } = setupApi({ enabled: false });

        renderPage();

        await findServerSwitch();
        expect(getFeedbackSwitch()).toBeDisabled();
        expect(getSaveButton()).toBeDisabled();
        expect(getCancelButton()).toBeDisabled();

        await userEvent.click(getServerSwitch());

        expect(getServerSwitch()).toBeChecked();
        expect(getFeedbackSwitch()).toBeEnabled();
        expect(getSaveButton()).toBeEnabled();
        expect(getCancelButton()).toBeEnabled();
        expect(requests).toEqual([]);
    });

    test('saving persists the new value', async () => {
        const { requests } = setupApi({ enabled: false });

        renderPage();

        await findServerSwitch();
        await userEvent.click(getServerSwitch());
        testServerRoute(server, '/api/admin/remote-mcp/settings', {
            enabled: true,
            feedbackOptIn: true,
        });

        await userEvent.click(getSaveButton());

        expect(
            await screen.findByText(
                'Remote MCP server has been successfully enabled',
            ),
        ).toBeInTheDocument();
        expect(requests).toEqual([{ enabled: true, feedbackOptIn: true }]);
        expect(getServerSwitch()).toBeChecked();
        expect(getFeedbackSwitch()).toBeChecked();
        expect(getSaveButton()).toBeDisabled();
        expect(getCancelButton()).toBeDisabled();
    });

    test('cancel resets both toggles to the saved values', async () => {
        setupApi({ enabled: true, feedbackOptIn: true });

        renderPage();

        await findServerSwitch();
        await userEvent.click(getFeedbackSwitch());
        await userEvent.click(getServerSwitch());

        await userEvent.click(getCancelButton());

        expect(getServerSwitch()).toBeChecked();
        expect(getFeedbackSwitch()).toBeChecked();
        expect(getSaveButton()).toBeDisabled();
    });

    test('saving the allowed apps sends the edited list', async () => {
        setupApi({ enabled: true, flags: { mcpAdminAllowedClients: true } });
        testServerRoute(server, '/api/admin/remote-mcp/allowed-clients', {
            redirectUris: ['https://claude.ai/api/mcp/auth_callback'],
            allowLocalClients: true,
        });
        const { requests } = testServerRoute(
            server,
            '/api/admin/remote-mcp/allowed-clients',
            null,
            'post',
            204,
        );
        const savedAllowedClients = {
            redirectUris: [
                'https://claude.ai/api/mcp/auth_callback',
                'https://app.example.com/oauth/*',
            ],
            allowLocalClients: false,
        };

        renderPage();

        const redirectUris = await screen.findByRole('textbox', {
            name: 'Redirect URIs',
        });
        await userEvent.type(
            redirectUris,
            '\n\n  https://app.example.com/oauth/*  ',
        );
        await userEvent.click(
            screen.getByRole('switch', {
                name: 'Allow browser login for apps on the user’s own computer',
            }),
        );
        testServerRoute(
            server,
            '/api/admin/remote-mcp/allowed-clients',
            savedAllowedClients,
        );
        const saveButton = screen.getByRole('button', {
            name: 'Save allowed apps',
        });
        await userEvent.click(saveButton);

        expect(
            await screen.findByText('Allowed apps saved'),
        ).toBeInTheDocument();
        expect(requests).toEqual([savedAllowedClients]);
        await waitFor(() => expect(saveButton).toBeDisabled());
    });

    test('warns that saving signs everyone out only while an app is being removed', async () => {
        setupApi({ enabled: true, flags: { mcpAdminAllowedClients: true } });
        testServerRoute(server, '/api/admin/remote-mcp/allowed-clients', {
            redirectUris: ['https://claude.ai/api/mcp/auth_callback'],
            allowLocalClients: true,
        });
        const signOutWarning = /everyone has to sign in/;

        renderPage();

        const redirectUris = await screen.findByRole('textbox', {
            name: 'Redirect URIs',
        });
        const localApps = screen.getByRole('switch', {
            name: 'Allow browser login for apps on the user’s own computer',
        });
        await userEvent.type(redirectUris, '\nhttps://app.example.com/oauth/*');
        expect(screen.queryByText(signOutWarning)).not.toBeInTheDocument();

        await userEvent.click(localApps);
        expect(screen.getByText(signOutWarning)).toBeInTheDocument();

        await userEvent.click(localApps);
        expect(screen.queryByText(signOutWarning)).not.toBeInTheDocument();

        await userEvent.clear(redirectUris);
        expect(screen.getByText(signOutWarning)).toBeInTheDocument();
    });

    test('shows error toast when save fails', async () => {
        setupApi({ enabled: true, postStatus: 500 });

        renderPage();

        await findServerSwitch();
        await userEvent.click(getServerSwitch());

        await userEvent.click(getSaveButton());

        expect(
            await screen.findByText('Action could not be performed'),
        ).toBeInTheDocument();
        expect(getServerSwitch()).not.toBeChecked();
        expect(getFeedbackSwitch()).toBeChecked();
        expect(getSaveButton()).toBeEnabled();
    });
});
