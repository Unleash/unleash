import { beforeEach, expect, test, vi } from 'vitest';
import { act, waitFor } from '@testing-library/react';
import { render, settleProviders } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import { http, HttpResponse } from 'msw';
import { setNewNavigationEnabled } from 'hooks/useNewNavigation';
import { fakeFlightRecorder, renderWithTracking } from 'utils/testTracking';
import { enableNewNavigation } from 'utils/testNewNavigation';
import { SIGNED_IN_USER_ID, sessionRoutes } from 'utils/testSession';
import { SignedInUserFlagsProvider } from 'component/providers/SignedInUserFlagsProvider/SignedInUserFlagsProvider';
import { UserSettingsProvider } from 'component/userSettings/UserSettingsProvider';
import { FlightRecorderProvider } from 'component/providers/FlightRecorderProvider/FlightRecorderProvider';
import { EventTrackerProvider } from 'component/providers/TrackerProvider/EventTrackerProvider';
import { NewNavigationPopup } from '../MainLayout/NewNavigationPopup/NewNavigationPopup.tsx';
import { SwitchBackPopup } from '../AppShell/SwitchBackPopup.tsx';
import { serverBackedKeys } from 'component/userSettings/serverBackedKeys';
import { NavigationViewRecorder } from './NavigationViewRecorder.tsx';

const server = testServerSetup();

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
});

const renderViewRecorder = () =>
    renderWithTracking(<NavigationViewRecorder />).trackEvent;

const viewed = (navigation: 'new' | 'classic') => [
    'navigation',
    {
        props: {
            eventType: 'view-navigation',
            action: 'succeeded',
            navigation,
        },
    },
];

test('records the navigation on load, and again after switching', async () => {
    testServerRoute(server, '/api/admin/ui-config', {
        flags: { improvedSidebarNavigation: true },
    });
    const trackEvent = renderViewRecorder();
    await waitFor(() =>
        expect(trackEvent.mock.calls).toEqual([viewed('classic')]),
    );

    act(() => setNewNavigationEnabled(true, { isServerBacked: false }));

    expect(trackEvent.mock.calls).toEqual([viewed('classic'), viewed('new')]);
});

test('records nothing where the new navigation is not available', async () => {
    let requested = false;
    testServerRoute(server, '/api/admin/ui-config', {
        flags: { improvedSidebarNavigation: false },
    });
    server.events.on('request:end', () => {
        requested = true;
    });
    const trackEvent = renderViewRecorder();
    await waitFor(() => expect(requested).toBe(true));
    await settleProviders();

    expect(trackEvent).not.toHaveBeenCalled();
});

test.each([
    '/mcp/consent?request_id=abc',
    '/splash/operators',
])('records nothing on %s until the user reaches a page with navigation', async (route) => {
    testServerRoute(server, '/api/admin/ui-config', {
        flags: { improvedSidebarNavigation: true },
    });
    let requested = false;
    server.events.on('request:end', () => {
        requested = true;
    });
    const { trackEvent } = renderWithTracking(<NavigationViewRecorder />, {
        route,
    });
    await waitFor(() => expect(requested).toBe(true));
    await settleProviders();
    expect(trackEvent).not.toHaveBeenCalled();

    act(() => {
        window.history.pushState({}, '', '/projects');
        window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(trackEvent.mock.calls).toEqual([viewed('classic')]);
});

test.each([
    { navigation: 'classic', optedIn: false },
    { navigation: 'new', optedIn: true },
])('records the $navigation navigation and its popup once the flight recorder starts', async ({
    navigation,
    optedIn,
}) => {
    if (optedIn) {
        enableNewNavigation();
    }
    testServerRoute(server, '/api/admin/ui-config', {
        unleashContext: { userId: 'u-1' },
        flags: {
            improvedSidebarNavigation: true,
            flightRecorderFrontend: {
                name: 'flightRecorderFrontend',
                enabled: true,
                payload: {
                    type: 'string',
                    value: 'https://recorder.example/events',
                },
            },
        },
    });
    const record = vi.fn();
    const createRecorder = () => fakeFlightRecorder(record);
    const navigationEvents = () =>
        record.mock.calls
            .map(([event]) => event)
            .filter((event) => event.eventName === 'navigation')
            .map(({ payload }) => [payload.eventType, payload.navigation]);

    render(
        <FlightRecorderProvider
            createRecorder={createRecorder}
            hostname='app.unleash-hosted.com'
        >
            <EventTrackerProvider>
                <NavigationViewRecorder />
                <NewNavigationPopup />
                <SwitchBackPopup />
            </EventTrackerProvider>
        </FlightRecorderProvider>,
    );

    await waitFor(() =>
        expect(navigationEvents()).toEqual([
            ['view-navigation', navigation],
            ['toggle-new-navigation', undefined],
        ]),
    );
});

test('records the saved navigation only once the saved settings have loaded', async () => {
    testServerRoute(server, '/api/admin/ui-config', {
        flags: { improvedSidebarNavigation: true, userSettings: true },
        unleashContext: { userId: String(SIGNED_IN_USER_ID) },
    });
    sessionRoutes(server).signIn();
    let release: () => void = () => {};
    const released = new Promise<void>((resolve) => {
        release = resolve;
    });
    let settingsRequested = false;
    server.use(
        http.get('/api/admin/user/settings', async () => {
            settingsRequested = true;
            await released;
            return HttpResponse.json({
                settings: { 'new-navigation:v1': { value: true } },
            });
        }),
    );
    const { trackEvent } = renderWithTracking(
        <SignedInUserFlagsProvider>
            <UserSettingsProvider keys={serverBackedKeys}>
                <NavigationViewRecorder />
            </UserSettingsProvider>
        </SignedInUserFlagsProvider>,
    );
    await waitFor(() => expect(settingsRequested).toBe(true));
    await settleProviders();
    expect(trackEvent).not.toHaveBeenCalled();

    release();

    await waitFor(() => expect(trackEvent.mock.calls).toEqual([viewed('new')]));
});
