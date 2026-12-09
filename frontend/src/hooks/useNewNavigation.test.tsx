import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { render } from 'utils/testRenderer';
import {
    recordSavedUserSettings,
    testServerRoute,
    testServerSetup,
} from 'utils/testServer';
import { getLocalStorageItem, setLocalStorageItem } from 'utils/storage';
import { toLocalStorageName } from 'utils/localStorageName';
import { SIGNED_IN_USER_ID, sessionRoutes } from 'utils/testSession';
import type { UserSettings } from 'component/userSettings/userSettingsClient';
import {
    serverBackedKeys,
    serverBackedSettings,
} from 'component/userSettings/serverBackedKeys';
import { SignedInUserFlagsProvider } from 'component/providers/SignedInUserFlagsProvider/SignedInUserFlagsProvider';
import {
    UserSettingsProvider,
    useUserSettingsStatus,
} from 'component/userSettings/UserSettingsProvider';
import { readStoredBoolean, useNewNavigation } from './useNewNavigation.ts';

const { newNavigation } = serverBackedSettings;

const server = testServerSetup();

const SETTINGS_PATH = '/api/admin/user/settings';

const storedValue = (key: string) =>
    getLocalStorageItem(toLocalStorageName(key));

const setFlags = (flags: { userSettings: boolean } = { userSettings: false }) =>
    testServerRoute(server, '/api/admin/ui-config', {
        flags: { improvedSidebarNavigation: true, ...flags },
    });

const NewNavigationControls = () => {
    const {
        navigation,
        setEnabled,
        showOptInPopup,
        postponeOptInPopup,
        dismissOptInPopup,
        showSwitchBackPopup,
        dismissSwitchBackPopup,
        showMenuHint,
        dismissMenuHint,
    } = useNewNavigation();

    return (
        <>
            <span>navigation: {navigation}</span>
            <span>opt-in popup: {showOptInPopup ? 'shown' : 'hidden'}</span>
            <span>
                switch-back popup: {showSwitchBackPopup ? 'shown' : 'hidden'}
            </span>
            <span>menu hint: {showMenuHint ? 'shown' : 'hidden'}</span>
            <button type='button' onClick={() => setEnabled(true)}>
                opt in
            </button>
            <button type='button' onClick={() => setEnabled(false)}>
                opt out
            </button>
            <button type='button' onClick={postponeOptInPopup}>
                postpone opt in
            </button>
            <button type='button' onClick={dismissOptInPopup}>
                dismiss opt in
            </button>
            <button type='button' onClick={dismissSwitchBackPopup}>
                dismiss switch back
            </button>
            <button type='button' onClick={dismissMenuHint}>
                dismiss menu hint
            </button>
        </>
    );
};

describe('useNewNavigation', () => {
    beforeEach(() => {
        window.localStorage.clear();
        window.sessionStorage.clear();
    });

    it('uses the new navigation when the opt-in is stored', async () => {
        setFlags();
        setLocalStorageItem(toLocalStorageName(newNavigation.optIn.key), true);

        render(<NewNavigationControls />);

        await screen.findByText('navigation: new');
    });

    it('saves the opt-in to user settings, dismissing the opt-in popup', async () => {
        setFlags({ userSettings: true });
        const saved = recordSavedUserSettings(server);
        render(<NewNavigationControls />);

        await screen.findByText('navigation: classic');
        await userEvent.click(screen.getByRole('button', { name: 'opt in' }));

        await screen.findByText('navigation: new');
        await waitFor(() =>
            expect(saved).toEqual([
                {
                    [newNavigation.optInPopupDismissed.key]: { value: true },
                },
                { [newNavigation.optIn.key]: { value: true } },
            ]),
        );
    });

    it('saves the dismissed opt-in popup to user settings', async () => {
        setFlags({ userSettings: true });
        const saved = recordSavedUserSettings(server);
        render(<NewNavigationControls />);

        await screen.findByText('opt-in popup: shown');
        await userEvent.click(
            screen.getByRole('button', { name: 'dismiss opt in' }),
        );

        await screen.findByText('opt-in popup: hidden');
        await waitFor(() =>
            expect(saved).toEqual([
                { [newNavigation.optInPopupDismissed.key]: { value: true } },
            ]),
        );
    });

    it('hides a postponed opt-in popup until the session ends', async () => {
        setFlags();
        const { unmount } = render(<NewNavigationControls />);
        await screen.findByText('opt-in popup: shown');
        await userEvent.click(
            screen.getByRole('button', { name: 'postpone opt in' }),
        );
        await screen.findByText('opt-in popup: hidden');

        unmount();
        const { unmount: unmountReloaded } = render(<NewNavigationControls />);
        await screen.findByText('navigation: classic');
        expect(screen.getByText('opt-in popup: hidden')).toBeInTheDocument();

        unmountReloaded();
        window.sessionStorage.clear();
        render(<NewNavigationControls />);

        await screen.findByText('opt-in popup: shown');
    });

    it('saves the dismissed switch-back popup to user settings', async () => {
        setFlags({ userSettings: true });
        setLocalStorageItem(toLocalStorageName(newNavigation.optIn.key), true);
        const saved = recordSavedUserSettings(server);
        render(<NewNavigationControls />);

        await screen.findByText('switch-back popup: shown');
        await userEvent.click(
            screen.getByRole('button', { name: 'dismiss switch back' }),
        );

        await screen.findByText('switch-back popup: hidden');
        await waitFor(() =>
            expect(saved).toEqual([
                {
                    [newNavigation.switchBackPopupDismissed.key]: {
                        value: true,
                    },
                },
            ]),
        );
    });

    it('hides the menu hint once it is dismissed', async () => {
        setFlags();
        render(<NewNavigationControls />);

        await screen.findByText('opt-in popup: shown');
        await userEvent.click(
            screen.getByRole('button', { name: 'dismiss opt in' }),
        );
        await screen.findByText('menu hint: shown');
        await userEvent.click(
            screen.getByRole('button', { name: 'dismiss menu hint' }),
        );

        await screen.findByText('menu hint: hidden');
    });

    it('hides the menu hint once the navigation changes', async () => {
        setFlags();
        render(<NewNavigationControls />);

        await screen.findByText('opt-in popup: shown');
        await userEvent.click(
            screen.getByRole('button', { name: 'dismiss opt in' }),
        );
        await screen.findByText('menu hint: shown');
        await userEvent.click(screen.getByRole('button', { name: 'opt in' }));

        await screen.findByText('navigation: new');
        expect(screen.getByText('menu hint: hidden')).toBeInTheDocument();
    });

    it('keeps the switch-back popup hidden after switching back', async () => {
        setFlags();
        setLocalStorageItem(toLocalStorageName(newNavigation.optIn.key), true);
        render(<NewNavigationControls />);

        await screen.findByText('switch-back popup: shown');
        await userEvent.click(screen.getByRole('button', { name: 'opt out' }));
        await screen.findByText('navigation: classic');
        await userEvent.click(screen.getByRole('button', { name: 'opt in' }));

        await screen.findByText('navigation: new');
        expect(
            screen.getByText('switch-back popup: hidden'),
        ).toBeInTheDocument();
    });

    it('keeps the opt-in only in local storage when user settings are off', async () => {
        setFlags({ userSettings: false });
        const saved = recordSavedUserSettings(server);
        render(<NewNavigationControls />);

        await screen.findByText('navigation: classic');
        await userEvent.click(screen.getByRole('button', { name: 'opt in' }));

        await screen.findByText('navigation: new');
        expect(storedValue(newNavigation.optIn.key)).toBe(true);
        expect(saved).toEqual([]);
    });
});

describe('useNewNavigation with settings saved in user settings', () => {
    const { signIn } = sessionRoutes(server);

    const serveSavedSettings = (settings: UserSettings) => {
        testServerRoute(server, '/api/admin/ui-config', {
            flags: { improvedSidebarNavigation: true, userSettings: true },
            unleashContext: { userId: String(SIGNED_IN_USER_ID) },
        });
        testServerRoute(server, SETTINGS_PATH, { settings });
        signIn();
    };

    const ControlsOnceSettingsLoad = () => {
        const isLoaded = useUserSettingsStatus() === 'loaded';
        return isLoaded ? <NewNavigationControls /> : null;
    };

    const renderWithUserSettings = () =>
        render(
            <SignedInUserFlagsProvider>
                <UserSettingsProvider keys={serverBackedKeys}>
                    <ControlsOnceSettingsLoad />
                </UserSettingsProvider>
            </SignedInUserFlagsProvider>,
        );

    beforeEach(() => {
        window.localStorage.clear();
    });

    it('uses the new navigation when the opt-in is saved', async () => {
        serveSavedSettings({ [newNavigation.optIn.key]: { value: true } });

        renderWithUserSettings();

        await screen.findByText('navigation: new');
    });

    it('hides the opt-in popup when its dismissal is saved', async () => {
        serveSavedSettings({
            [newNavigation.optInPopupDismissed.key]: { value: true },
        });

        renderWithUserSettings();

        await screen.findByText('opt-in popup: hidden');
    });

    it('hides the switch-back popup when its dismissal is saved', async () => {
        serveSavedSettings({
            [newNavigation.optIn.key]: { value: true },
            [newNavigation.switchBackPopupDismissed.key]: { value: true },
        });

        renderWithUserSettings();

        await screen.findByText('navigation: new');
        expect(
            screen.getByText('switch-back popup: hidden'),
        ).toBeInTheDocument();
    });
});

describe('readStoredBoolean', () => {
    const setting = { key: 'stored-boolean:v1', defaultValue: true };

    beforeEach(() => {
        window.localStorage.clear();
    });

    it('prefers the stored boolean over the default', () => {
        setLocalStorageItem(toLocalStorageName(setting.key), false);

        expect(readStoredBoolean(setting)).toBe(false);
    });

    it('falls back to the default when nothing is stored', () => {
        expect(readStoredBoolean(setting)).toBe(true);
    });

    it('falls back to the default when the stored value is not a boolean', () => {
        setLocalStorageItem(toLocalStorageName(setting.key), 'false');

        expect(readStoredBoolean(setting)).toBe(true);
    });
});
