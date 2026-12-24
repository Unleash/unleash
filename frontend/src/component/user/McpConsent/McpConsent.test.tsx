import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { render, settleProviders } from 'utils/testRenderer';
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

const recordVisitedAddresses = () => {
    const visited: string[] = [];
    vi.stubGlobal('location', {
        href: window.location.href,
        replace: (url: string) => visited.push(url),
    });
    return visited;
};

const showPageInFrontForASecond = async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    await showPage();
    act(() => vi.advanceTimersByTime(1000));
};

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

test('sends the browser to the app after the user allows it', async () => {
    await showPageInFrontForASecond();
    const answer = testServerRoute(
        server,
        '/api/admin/mcp/oauth/pending-authorization',
        { redirectUrl: 'http://127.0.0.1:33418/callback?code=abc' },
        'post',
    );
    const visited = recordVisitedAddresses();

    await userEvent.click(
        screen.getByRole('combobox', { name: 'Stay connected for' }),
    );
    await userEvent.click(screen.getByRole('option', { name: '30 days' }));
    await userEvent.click(screen.getByRole('button', { name: 'Allow' }));

    await waitFor(() =>
        expect(visited).toEqual(['http://127.0.0.1:33418/callback?code=abc']),
    );
    expect(answer.requests).toEqual([
        { requestId: 'request-1', decision: 'allow', expiresInDays: 30 },
    ]);
    expect(screen.getByRole('button', { name: 'Allow' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Deny' })).toBeDisabled();
});

test('sends the browser to the app after the user denies it', async () => {
    await showPage();
    const answer = testServerRoute(
        server,
        '/api/admin/mcp/oauth/pending-authorization',
        { redirectUrl: 'http://127.0.0.1:33418/callback?error=access_denied' },
        'post',
    );
    const visited = recordVisitedAddresses();

    await userEvent.click(screen.getByRole('button', { name: 'Deny' }));

    await waitFor(() =>
        expect(visited).toEqual([
            'http://127.0.0.1:33418/callback?error=access_denied',
        ]),
    );
    expect(answer.requests).toEqual([
        { requestId: 'request-1', decision: 'deny', expiresInDays: 7 },
    ]);
});

test('says the sign-in has expired when the answer comes too late', async () => {
    await showPageInFrontForASecond();
    testServerRoute(
        server,
        '/api/admin/mcp/oauth/pending-authorization',
        badRequest('This MCP sign-in is invalid or has expired.'),
        'post',
        400,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Allow' }));

    await screen.findByRole('heading', {
        name: 'This sign-in is invalid or has expired',
    });
    expect(screen.queryAllByRole('button')).toEqual([]);
});

test('keeps Allow off while the page is behind another window', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.spyOn(document, 'hasFocus').mockReturnValue(false);
    await showPage();

    act(() => vi.advanceTimersByTime(5000));

    expect(screen.getByRole('button', { name: 'Allow' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Deny' })).toBeEnabled();
});

test('makes the user wait a second again after they come back to the page', async () => {
    await showPageInFrontForASecond();

    act(() => {
        window.dispatchEvent(new Event('blur'));
        window.dispatchEvent(new Event('focus'));
        vi.advanceTimersByTime(999);
    });

    expect(screen.getByRole('button', { name: 'Allow' })).toBeDisabled();

    act(() => vi.advanceTimersByTime(1));

    expect(screen.getByRole('button', { name: 'Allow' })).toBeEnabled();
});

test('shows nothing to click when another page embeds it', async () => {
    vi.stubGlobal('top', {});
    setupApi({
        clientName: 'Claude Code',
        redirectUri: 'http://127.0.0.1:33418/callback',
    });

    render(<McpConsent />, { route: '/mcp/consent?request_id=request-1' });

    await screen.findByRole('heading', {
        name: 'Open this page in its own tab',
    });
    await settleProviders();
    expect(screen.queryAllByRole('button')).toEqual([]);
    expect(screen.queryByText('http://127.0.0.1:33418/callback')).toBeNull();
});
