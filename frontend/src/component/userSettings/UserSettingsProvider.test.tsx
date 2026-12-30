import type { ReactNode } from 'react';
import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, test } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import { USER_ENDPOINT_PATH } from 'hooks/api/getters/useAuth/useAuthEndpoint';
import { render, settleProviders } from 'utils/testRenderer';
import { getLocalStorageItem, setLocalStorageItem } from 'utils/storage';
import { toLocalStorageName } from 'utils/localStorageName';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import {
    captureSwrMutate,
    SIGNED_IN_USER_ID,
    sessionRoutes,
} from 'utils/testSession';
import { SignedInUserFlagsProvider } from 'component/providers/SignedInUserFlagsProvider/SignedInUserFlagsProvider';
import {
    UserSettingsProvider,
    useUserSettingsStatus,
} from './UserSettingsProvider.tsx';
import type { UserSettings } from './userSettingsClient.ts';
import { SYNCED_KEYS_KEY } from './copyLocalValues.ts';

const server = testServerSetup();

const SERVER_BACKED_KEY = 'server-backed:v1';
const serverBackedKeys = [{ key: SERVER_BACKED_KEY, defaultValue: '' }];
const SERVER_BACKED_NAME = toLocalStorageName(SERVER_BACKED_KEY);

const UI_CONFIG_PATH = '/api/admin/ui-config';
const SETTINGS_PATH = '/api/admin/user/settings';

const { signIn, signOut } = sessionRoutes(server);

const uiConfigFor = (
    userId: number | undefined,
    flags: {
        userSettings?: boolean;
        userSettingsCopyLocalValues?: boolean;
    } = {},
) => ({
    flags,
    unleashContext: userId === undefined ? {} : { userId: String(userId) },
});

const answerSettings = (respond: () => Promise<Response>) => {
    let calls = 0;
    server.use(
        http.get(SETTINGS_PATH, () => {
            calls++;
            return respond();
        }),
    );
    return { calls: () => calls };
};

const heldSettingsLoads = (settings: UserSettings = {}) => {
    const releases: Array<() => void> = [];
    const route = answerSettings(
        () =>
            new Promise<Response>((resolve) => {
                releases.push(() => resolve(HttpResponse.json({ settings })));
            }),
    );
    const release = (call: number) => releases[call]();
    return { ...route, release };
};

const recordSaves = () => {
    const saves: UserSettings[] = [];
    server.use(
        http.put(SETTINGS_PATH, async ({ request }) => {
            const { settings } = (await request.json()) as {
                settings: UserSettings;
            };
            saves.push(settings);
            return new HttpResponse(null, { status: 204 });
        }),
    );
    return saves;
};

const StatusProbe = () => {
    const status = useUserSettingsStatus();
    return <p>status: {status}</p>;
};

const StoredValueProbe = () => {
    const status = useUserSettingsStatus();
    const storedValue = getLocalStorageItem(SERVER_BACKED_NAME);
    return (
        <p>
            {status}: {String(storedValue)}
        </p>
    );
};

const renderInProviders = (children: ReactNode) =>
    render(
        <SignedInUserFlagsProvider>
            <UserSettingsProvider keys={serverBackedKeys}>
                {children}
            </UserSettingsProvider>
        </SignedInUserFlagsProvider>,
    );

const renderProvider = () => {
    const { CaptureMutate, revalidate } = captureSwrMutate();
    renderInProviders(
        <>
            <CaptureMutate />
            <StatusProbe />
        </>,
    );
    const refetchUser = () => revalidate(USER_ENDPOINT_PATH);
    return { refetchUser };
};

const expectStatus = async (status: string) =>
    expect(await screen.findByText(`status: ${status}`)).toBeInTheDocument();

describe('UserSettingsProvider', () => {
    beforeEach(() => {
        window.localStorage.clear();
    });

    test('is off outside the provider', async () => {
        render(<StatusProbe />);

        await expectStatus('off');
    });

    test('stays pending without loading settings while signed out', async () => {
        signOut();
        testServerRoute(
            server,
            UI_CONFIG_PATH,
            uiConfigFor(undefined, { userSettings: true }),
        );
        const settings = answerSettings(async () =>
            HttpResponse.json({ settings: {} }),
        );

        renderProvider();
        await settleProviders();
        await settleProviders();

        await expectStatus('pending');
        expect(settings.calls()).toBe(0);
    });

    test('is off without loading settings when the userSettings flag is off', async () => {
        signIn();
        testServerRoute(server, UI_CONFIG_PATH, uiConfigFor(SIGNED_IN_USER_ID));
        const settings = answerSettings(async () =>
            HttpResponse.json({ settings: {} }),
        );

        renderProvider();

        await expectStatus('off');
        expect(settings.calls()).toBe(0);
    });

    test('stays pending until the settings arrive', async () => {
        signIn();
        testServerRoute(
            server,
            UI_CONFIG_PATH,
            uiConfigFor(SIGNED_IN_USER_ID, { userSettings: true }),
        );
        const settings = heldSettingsLoads();

        renderProvider();
        await expectStatus('pending');
        await settleProviders();
        expect(settings.calls()).toBe(1);

        settings.release(0);

        await expectStatus('loaded');
    });

    test('stays pending on the next sign-in when the previous settings load answers after sign-out', async () => {
        signIn();
        testServerRoute(
            server,
            UI_CONFIG_PATH,
            uiConfigFor(SIGNED_IN_USER_ID, { userSettings: true }),
        );
        const settings = heldSettingsLoads();

        const { refetchUser } = renderProvider();
        await settleProviders();
        expect(settings.calls()).toBe(1);

        signOut();
        await refetchUser();
        await act(async () => settings.release(0));
        await settleProviders();

        signIn();
        await refetchUser();
        await settleProviders();
        expect(settings.calls()).toBe(2);
        await expectStatus('pending');

        await act(async () => settings.release(1));
        await expectStatus('loaded');
    });

    test('children see the server values once settings are loaded', async () => {
        signIn();
        testServerRoute(
            server,
            UI_CONFIG_PATH,
            uiConfigFor(SIGNED_IN_USER_ID, { userSettings: true }),
        );
        testServerRoute(server, SETTINGS_PATH, {
            settings: { 'server-backed:v1': { value: 'from server' } },
        });

        renderInProviders(<StoredValueProbe />);

        expect(
            await screen.findByText('loaded: from server'),
        ).toBeInTheDocument();
    });

    test('does not write the server values when the load ends after the provider is gone', async () => {
        signIn();
        testServerRoute(
            server,
            UI_CONFIG_PATH,
            uiConfigFor(SIGNED_IN_USER_ID, { userSettings: true }),
        );
        const settings = heldSettingsLoads({
            'server-backed:v1': { value: 'from server' },
        });

        const { unmount } = renderInProviders(<StatusProbe />);
        await settleProviders();
        expect(settings.calls()).toBe(1);
        unmount();
        settings.release(0);
        await settleProviders();

        expect(getLocalStorageItem(SERVER_BACKED_NAME)).toBeUndefined();
    });

    test('copies local values to the server when the copy flag is on', async () => {
        signIn();
        testServerRoute(
            server,
            UI_CONFIG_PATH,
            uiConfigFor(SIGNED_IN_USER_ID, {
                userSettings: true,
                userSettingsCopyLocalValues: true,
            }),
        );
        testServerRoute(server, SETTINGS_PATH, { settings: {} });
        setLocalStorageItem(SERVER_BACKED_NAME, 'from local');
        const saves = recordSaves();

        renderProvider();

        await expectStatus('loaded');
        await waitFor(() =>
            expect(saves).toContainEqual({
                [SERVER_BACKED_KEY]: { value: 'from local' },
            }),
        );
    });

    test('does not copy local values when the loaded settings list every key as synced', async () => {
        signIn();
        testServerRoute(
            server,
            UI_CONFIG_PATH,
            uiConfigFor(SIGNED_IN_USER_ID, {
                userSettings: true,
                userSettingsCopyLocalValues: true,
            }),
        );
        testServerRoute(server, SETTINGS_PATH, {
            settings: {
                [SERVER_BACKED_KEY]: { value: 'from server' },
                [SYNCED_KEYS_KEY]: { value: [SERVER_BACKED_KEY] },
            },
        });
        setLocalStorageItem(SERVER_BACKED_NAME, 'from local');
        const saves = recordSaves();

        renderProvider();

        await expectStatus('loaded');
        await settleProviders();
        expect(saves).toEqual([]);
    });

    test('does not copy local values when the copy flag is off', async () => {
        signIn();
        testServerRoute(
            server,
            UI_CONFIG_PATH,
            uiConfigFor(SIGNED_IN_USER_ID, { userSettings: true }),
        );
        testServerRoute(server, SETTINGS_PATH, { settings: {} });
        setLocalStorageItem(SERVER_BACKED_NAME, 'from local');
        const saves = recordSaves();

        renderProvider();

        await expectStatus('loaded');
        await settleProviders();
        expect(saves).toEqual([]);
    });
});
