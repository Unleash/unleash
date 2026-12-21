import { screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { render } from 'utils/testRenderer';
import { badRequest, testServerRoute, testServerSetup } from 'utils/testServer';
import { McpConsent } from './McpConsent.tsx';

const server = testServerSetup();

const setupApi = (pendingAuthorization: object, status = 200) => {
    testServerRoute(server, '/api/admin/ui-config', {
        flags: { mcpConsentStep: true },
    });
    testServerRoute(
        server,
        '/api/admin/mcp/oauth/pending-authorization',
        pendingAuthorization,
        'get',
        status,
        { requestId: 'request-1' },
    );
};

const showPage = async () => {
    setupApi({
        clientName: 'Claude Code',
        redirectUri: 'http://127.0.0.1:33418/callback',
    });
    render(<McpConsent />, { route: '/mcp/consent?request_id=request-1' });
    await screen.findByRole('heading', {
        name: 'Claude Code wants to connect to Unleash',
    });
};

test('shows which app asks to connect and its full address', async () => {
    await showPage();

    expect(screen.getByText('http://127.0.0.1:33418/callback')).toBeVisible();
});

test('says an expired sign-in has to start again from the app', async () => {
    setupApi(badRequest('This MCP sign-in is invalid or has expired.'), 400);

    render(<McpConsent />, { route: '/mcp/consent?request_id=request-1' });

    await screen.findByRole('heading', {
        name: 'This sign-in is invalid or has expired',
    });
    expect(screen.getByText('Start it again from the app.')).toBeVisible();
});
