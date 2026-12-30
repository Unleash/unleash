import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, onTestFinished } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { SWRConfig } from 'swr';
import FlagProvider from '@unleash/proxy-client-react';
import { render, settleProviders } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import { testUnleashClient } from 'utils/testUnleashClient';
import {
    captureSwrMutate,
    SIGNED_IN_USER_ID,
    sessionRoutes,
} from 'utils/testSession';
import { App } from './App';
import { SignedInUserFlagsProvider } from './providers/SignedInUserFlagsProvider/SignedInUserFlagsProvider.tsx';
import { UserSettingsProvider } from './userSettings/UserSettingsProvider.tsx';
import { serverBackedKeys } from './userSettings/serverBackedKeys.ts';
import { renderWithTracking } from 'utils/testTracking';
import { USER_ENDPOINT_PATH } from 'hooks/api/getters/useAuth/useAuthEndpoint';
// Preload the lazy uxtweak chunk so the anonymous test's absence assertion
// can't pass by racing React.lazy — with the module already in the cache,
// a settled tree really has rendered everything it ever would.
import './uxtweak/UxTweakRunner.tsx';

const server = testServerSetup();

const { signIn: setupLoggedIn, signOut: setupLoggedOut } =
    sessionRoutes(server);

const setupSharedRoutes = (flags: object = { uxTweakSurveys: true }) => {
    testServerRoute(server, '/api/admin/ui-config', { flags });
    testServerRoute(server, '/api/admin/projects', { projects: [] });
};

const everyPageSurveyFlag = {
    name: 'uxtweak-survey-all-abc1',
    enabled: true,
    impressionData: false,
    variant: {
        name: 'config',
        enabled: true,
        feature_enabled: true,
        payload: {
            type: 'json',
            value: JSON.stringify({
                v: 1,
                surveyId: 'sv_1',
                page: '*',
                title: 'Quick feedback',
                intro: '',
                questions: [
                    {
                        id: 'q1',
                        type: 'rating',
                        prompt: 'Rate this page',
                        required: true,
                    },
                ],
                submitBase: 'https://uxtweak.example.com',
            }),
        },
    },
};

const renderApp = (route: string, sibling?: ReactNode) =>
    render(
        <FlagProvider
            unleashClient={testUnleashClient([everyPageSurveyFlag])}
            startClient={false}
        >
            <App />
            {sibling}
        </FlagProvider>,
        { route },
    );

const appWithUserSettings = (sibling?: ReactNode) => (
    <FlagProvider unleashClient={testUnleashClient([])} startClient={false}>
        <SignedInUserFlagsProvider>
            <UserSettingsProvider keys={serverBackedKeys}>
                <App />
                {sibling}
            </UserSettingsProvider>
        </SignedInUserFlagsProvider>
    </FlagProvider>
);

const trackRequestedPaths = () => {
    const requested: string[] = [];
    const track = ({ request }: { request: Request }) => {
        requested.push(new URL(request.url).pathname);
    };
    server.events.on('request:start', track);
    onTestFinished(() => {
        server.events.removeListener('request:start', track);
    });
    return requested;
};

describe('App after the session ends', () => {
    it('does not show errors cached while logged out once the user signs back in', async () => {
        setupSharedRoutes();
        setupLoggedIn();
        const { CaptureMutate, revalidate } = captureSwrMutate();
        renderApp('/projects', <CaptureMutate />);
        expect(
            await screen.findByRole('heading', { name: 'Projects (0)' }),
        ).toBeInTheDocument();

        setupLoggedOut();
        testServerRoute(server, '/api/admin/projects', {}, 'get', 401);
        await revalidate('api/admin/projects');
        await revalidate(USER_ENDPOINT_PATH);
        expect(
            await screen.findByText('Sign in to your instance'),
        ).toBeInTheDocument();

        setupLoggedIn();
        testServerRoute(server, '/api/admin/projects', { projects: [] });
        await revalidate(USER_ENDPOINT_PATH);

        expect(
            await screen.findByRole('heading', { name: /^Projects/ }),
        ).toBeInTheDocument();
        expect(
            screen.queryByText('Error fetching projects'),
        ).not.toBeInTheDocument();
        await settleProviders();
    });
});

describe('App when logged out', () => {
    it('sends a protected route to login, requesting only what the login page needs', async () => {
        testServerRoute(server, '/api/admin/ui-config', {
            versionInfo: { current: { enterprise: '7.0.0' } },
        });
        setupLoggedOut();
        const requested = trackRequestedPaths();

        renderApp('/projects');

        expect(
            await screen.findByText('Sign in to your instance'),
        ).toBeInTheDocument();
        await settleProviders();
        expect(new Set(requested)).toEqual(
            new Set(['/api/admin/user', '/api/admin/ui-config']),
        );
    });
});

describe('App research widget gating', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    it('shows no research widgets before the user logs in', async () => {
        setupSharedRoutes();
        setupLoggedOut();
        renderApp('/login');

        await waitFor(() =>
            expect(screen.queryByRole('progressbar')).not.toBeInTheDocument(),
        );
        await settleProviders();
        await settleProviders();
        expect(screen.queryByText('Quick feedback')).not.toBeInTheDocument();
    });

    it('shows a matching survey once the user is logged in', async () => {
        setupSharedRoutes();
        setupLoggedIn();
        renderApp('/login');

        expect(await screen.findByText('Quick feedback')).toBeInTheDocument();
    });

    it('shows no research widgets when the uxTweakSurveys flag is off', async () => {
        setupSharedRoutes({});
        setupLoggedIn();
        renderApp('/login');

        await waitFor(() =>
            expect(screen.queryByRole('progressbar')).not.toBeInTheDocument(),
        );
        await settleProviders();
        await settleProviders();
        expect(screen.queryByText('Quick feedback')).not.toBeInTheDocument();
    });
});

describe('App ui-config requests', () => {
    const setupUiConfigForUser = () => {
        testServerRoute(server, '/api/admin/ui-config', {
            flags: {},
            unleashContext: { userId: String(SIGNED_IN_USER_ID) },
        });
    };

    const countUiConfigRequests = () => {
        const requested = trackRequestedPaths();
        return () =>
            requested.filter((path) => path === '/api/admin/ui-config').length;
    };

    // The test renderer turns SWR deduping off, so every component mounting
    // with ui-config would fetch it again. Production dedupes those mounts;
    // a window no test outlasts leaves only the explicit refetches to count.
    const renderWithMountsDeduped = (sibling?: ReactNode) =>
        render(
            <SWRConfig value={{ dedupingInterval: 60_000 }}>
                {appWithUserSettings(sibling)}
            </SWRConfig>,
            { route: '/projects' },
        );

    it('fetches ui-config once on a page load by a signed-in user', async () => {
        setupUiConfigForUser();
        testServerRoute(server, '/api/admin/projects', { projects: [] });
        setupLoggedIn();
        const uiConfigRequests = countUiConfigRequests();

        renderWithMountsDeduped();

        expect(
            await screen.findByRole('heading', { name: 'Projects (0)' }),
        ).toBeInTheDocument();
        await settleProviders();
        expect(uiConfigRequests()).toBe(1);
    });

    it('refetches ui-config once after sign-in', async () => {
        setupSharedRoutes({});
        setupLoggedOut();
        const { CaptureMutate, revalidate } = captureSwrMutate();
        const uiConfigRequests = countUiConfigRequests();
        renderWithMountsDeduped(<CaptureMutate />);
        expect(
            await screen.findByText('Sign in to your instance'),
        ).toBeInTheDocument();
        await settleProviders();
        const requestsBeforeSignIn = uiConfigRequests();

        setupUiConfigForUser();
        setupLoggedIn();
        await revalidate(USER_ENDPOINT_PATH);

        expect(
            await screen.findByRole('heading', { name: 'Projects (0)' }),
        ).toBeInTheDocument();
        await settleProviders();
        expect(uiConfigRequests() - requestsBeforeSignIn).toBe(1);
    });
});

describe('App while user settings load', () => {
    const setupSettingsFlagOn = () => {
        testServerRoute(server, '/api/admin/ui-config', {
            flags: { userSettings: true },
            unleashContext: { userId: String(SIGNED_IN_USER_ID) },
        });
        testServerRoute(server, '/api/admin/projects', { projects: [] });
    };

    const renderAppWithUserSettings = (route: string) =>
        render(appWithUserSettings(), { route });

    it('keeps the loader up until the signed-in user settings load', async () => {
        setupSettingsFlagOn();
        setupLoggedIn();
        let release: () => void = () => {};
        const released = new Promise<void>((resolve) => {
            release = resolve;
        });
        let settingsRequested = false;
        server.use(
            http.get('/api/admin/user/settings', async () => {
                settingsRequested = true;
                await released;
                return HttpResponse.json({ settings: {} });
            }),
        );

        renderAppWithUserSettings('/projects');
        await waitFor(() => expect(settingsRequested).toBe(true));
        await settleProviders();

        expect(screen.getByLabelText('Loading')).toBeInTheDocument();
        expect(
            screen.queryByRole('heading', { name: /^Projects/ }),
        ).not.toBeInTheDocument();

        release();

        expect(
            await screen.findByRole('heading', { name: 'Projects (0)' }),
        ).toBeInTheDocument();
    });

    it('opens the app when loading the user settings fails', async () => {
        setupSettingsFlagOn();
        setupLoggedIn();
        testServerRoute(server, '/api/admin/user/settings', null, 'get', 403);

        renderAppWithUserSettings('/projects');

        expect(
            await screen.findByRole('heading', { name: 'Projects (0)' }),
        ).toBeInTheDocument();
    });

    it('shows the login page to a signed-out user without waiting for settings', async () => {
        setupSettingsFlagOn();
        setupLoggedOut();

        renderAppWithUserSettings('/projects');

        expect(
            await screen.findByText('Sign in to your instance'),
        ).toBeInTheDocument();
    });
});

describe('App navigation tracking', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    const setupNavigationForUser = () => {
        testServerRoute(server, '/api/admin/ui-config', {
            flags: { userSettings: true, improvedSidebarNavigation: true },
            unleashContext: { userId: String(SIGNED_IN_USER_ID) },
        });
        testServerRoute(server, '/api/admin/projects', { projects: [] });
        setupLoggedIn();
    };

    const renderAppWithTracking = () => {
        const { trackedProps } = renderWithTracking(appWithUserSettings(), {
            route: '/projects',
        });
        return () => trackedProps('navigation');
    };

    it('records the navigation saved for the user once, across pages', async () => {
        setupNavigationForUser();
        testServerRoute(server, '/api/admin/user/settings', {
            settings: { 'new-navigation:v1': { value: true } },
        });
        const navigationEvents = renderAppWithTracking();
        const navigationViews = () =>
            navigationEvents().filter(
                (props) => props.eventType === 'view-navigation',
            );
        await waitFor(() => expect(navigationViews()).toHaveLength(1));

        act(() => {
            window.history.pushState({}, '', '/profile');
            window.dispatchEvent(new PopStateEvent('popstate'));
        });
        await settleProviders();

        expect(window.location.pathname).toBe('/profile');
        expect(navigationViews()).toEqual([
            {
                eventType: 'view-navigation',
                action: 'succeeded',
                navigation: 'new',
            },
        ]);
    });

    it('records no view or popup opening from a load where the saved settings failed to load', async () => {
        setupNavigationForUser();
        testServerRoute(server, '/api/admin/user/settings', null, 'get', 403);

        const navigationEvents = renderAppWithTracking();

        expect(
            await screen.findByRole('region', {
                name: 'New navigation available',
            }),
        ).toBeInTheDocument();
        await settleProviders();
        expect(navigationEvents()).toEqual([]);
    });
});
