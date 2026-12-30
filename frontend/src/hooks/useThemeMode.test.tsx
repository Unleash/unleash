import { act, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useTheme } from '@mui/material';
import { beforeEach, describe, expect, it } from 'vitest';
import { getLocalStorageItem, setLocalStorageItem } from 'utils/storage';
import { toLocalStorageName } from 'utils/localStorageName';
import { render } from 'utils/testRenderer';
import {
    recordSavedUserSettings,
    testServerRoute,
    testServerSetup,
} from 'utils/testServer';
import { captureSwrMutate, sessionRoutes } from 'utils/testSession';
import { serveUserSettings } from 'utils/testUserSettings';
import { SignedInUserFlagsProvider } from 'component/providers/SignedInUserFlagsProvider/SignedInUserFlagsProvider';
import { serverBackedKeys } from 'component/userSettings/serverBackedKeys';
import {
    UserSettingsProvider,
    useUserSettingsStatus,
} from 'component/userSettings/UserSettingsProvider';
import { ThemeProvider } from 'themes/ThemeProvider';
import { lightTheme } from 'themes/theme';
import { darkTheme } from 'themes/dark-theme';
import { type themeMode, useThemeMode } from './useThemeMode';

const server = testServerSetup();

const THEME_NAME = toLocalStorageName('theme:v1');
const LEGACY_THEME_NAME = 'unleash-theme';

// jsdom doesn't implement matchMedia (which MUI's useMediaQuery relies on),
// so provide a settable stand-in to drive the OS preference
const setOsPrefersDark = (prefersDark: boolean) => {
    window.matchMedia = ((query: string) => ({
        matches: prefersDark,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
    })) as typeof window.matchMedia;
};

const renderUseThemeMode = (initialMode: themeMode) => {
    setLocalStorageItem(THEME_NAME, initialMode);
    return renderHook(() => useThemeMode());
};

beforeEach(() => {
    localStorage.clear();
    setOsPrefersDark(false);
});

describe('resolveTheme', () => {
    it('returns the light theme for the light mode', () => {
        expect(renderUseThemeMode('light').result.current.resolveTheme()).toBe(
            lightTheme,
        );
    });

    it('returns the dark theme for the dark mode', () => {
        expect(renderUseThemeMode('dark').result.current.resolveTheme()).toBe(
            darkTheme,
        );
    });

    it('follows a light OS preference when set to system', () => {
        setOsPrefersDark(false);

        expect(renderUseThemeMode('system').result.current.resolveTheme()).toBe(
            lightTheme,
        );
    });

    it('follows a dark OS preference when set to system', () => {
        setOsPrefersDark(true);

        expect(renderUseThemeMode('system').result.current.resolveTheme()).toBe(
            darkTheme,
        );
    });
});

describe('setThemeMode', () => {
    it('updates the mode and persists it', () => {
        const { result } = renderUseThemeMode('light');

        act(() => result.current.setThemeMode('system'));

        expect(result.current.themeMode).toBe('system');
        expect(getLocalStorageItem(THEME_NAME)).toBe('system');
    });
});

describe('onSetThemeMode', () => {
    it('toggles light to dark and persists', () => {
        const { result } = renderUseThemeMode('light');

        act(() => result.current.onSetThemeMode());

        expect(result.current.themeMode).toBe('dark');
        expect(getLocalStorageItem(THEME_NAME)).toBe('dark');
    });

    it('toggles dark to light and persists', () => {
        const { result } = renderUseThemeMode('dark');

        act(() => result.current.onSetThemeMode());

        expect(result.current.themeMode).toBe('light');
        expect(getLocalStorageItem(THEME_NAME)).toBe('light');
    });

    it('toggles system on a light OS to dark', () => {
        setOsPrefersDark(false);
        const { result } = renderUseThemeMode('system');

        act(() => result.current.onSetThemeMode());

        expect(result.current.themeMode).toBe('dark');
    });

    it('toggles system on a dark OS to light', () => {
        setOsPrefersDark(true);
        const { result } = renderUseThemeMode('system');

        act(() => result.current.onSetThemeMode());

        expect(result.current.themeMode).toBe('light');
    });
});

describe('stored theme', () => {
    const storedThemeMode = () =>
        renderHook(() => useThemeMode()).result.current.themeMode;

    it('uses the theme stored under the legacy name', () => {
        setLocalStorageItem(LEGACY_THEME_NAME, 'dark');

        expect(storedThemeMode()).toBe('dark');
    });

    it('prefers the theme stored under the key name over the legacy one', () => {
        setLocalStorageItem(LEGACY_THEME_NAME, 'dark');
        setLocalStorageItem(THEME_NAME, 'light');

        expect(storedThemeMode()).toBe('light');
    });

    it('follows the system when nothing is stored', () => {
        expect(storedThemeMode()).toBe('system');
    });

    it('follows the system when the stored theme is unknown', () => {
        setLocalStorageItem(THEME_NAME, 'blue');

        expect(storedThemeMode()).toBe('system');
    });
});

describe('with user settings', () => {
    const { signIn } = sessionRoutes(server);

    const AppliedTheme = () => {
        const isDark = useTheme().palette === darkTheme.palette;
        const status = useUserSettingsStatus();
        return (
            <p>
                {status}: {isDark ? 'dark' : 'light'}
            </p>
        );
    };

    const DarkThemeButton = () => {
        const { setThemeMode } = useThemeMode();
        return (
            <button type='button' onClick={() => setThemeMode('dark')}>
                use dark theme
            </button>
        );
    };

    const { CaptureMutate, revalidate } = captureSwrMutate();

    const renderApp = () =>
        render(
            <SignedInUserFlagsProvider>
                <UserSettingsProvider keys={serverBackedKeys}>
                    <ThemeProvider>
                        <CaptureMutate />
                        <AppliedTheme />
                        <DarkThemeButton />
                    </ThemeProvider>
                </UserSettingsProvider>
            </SignedInUserFlagsProvider>,
        );

    const chooseDarkTheme = () =>
        userEvent.click(screen.getByRole('button', { name: 'use dark theme' }));

    beforeEach(() => {
        signIn();
    });

    it('saves a chosen theme to user settings', async () => {
        serveUserSettings(server);
        const saved = recordSavedUserSettings(server);
        renderApp();
        await screen.findByText('loaded: light');

        await chooseDarkTheme();

        await screen.findByText('loaded: dark');
        await waitFor(() =>
            expect(saved).toEqual([{ 'theme:v1': { value: 'dark' } }]),
        );
    });

    it('keeps a chosen theme in the browser only when user settings are off', async () => {
        serveUserSettings(server, { flags: { userSettings: false } });
        const saved = recordSavedUserSettings(server);
        renderApp();
        await screen.findByText('off: light');

        await chooseDarkTheme();

        await screen.findByText('off: dark');
        expect(getLocalStorageItem(THEME_NAME)).toBe('dark');
        expect(saved).toEqual([]);
    });

    it('replaces the local theme with the saved one once settings load', async () => {
        serveUserSettings(server, {
            settings: { 'theme:v1': { value: 'dark' } },
        });
        setLocalStorageItem(THEME_NAME, 'light');

        renderApp();

        await screen.findByText('pending: light');
        await screen.findByText('loaded: dark');
    });

    it('applies a theme saved elsewhere when the settings load again', async () => {
        serveUserSettings(server, {
            settings: { 'theme:v1': { value: 'light' } },
        });
        recordSavedUserSettings(server);
        renderApp();
        await screen.findByText('loaded: light');

        serveUserSettings(server, {
            flags: { userSettingsCopyLocalValues: true },
            settings: { 'theme:v1': { value: 'dark' } },
        });
        await revalidate('/api/admin/ui-config');

        await screen.findByText('loaded: dark');
    });

    it('keeps the local theme when settings fail to load', async () => {
        serveUserSettings(server);
        testServerRoute(server, '/api/admin/user/settings', {}, 'get', 403);
        setLocalStorageItem(THEME_NAME, 'dark');

        renderApp();

        await screen.findByText('failed: dark');
    });

    it('uploads a theme stored under the legacy name', async () => {
        serveUserSettings(server, {
            flags: { userSettingsCopyLocalValues: true },
        });
        setLocalStorageItem(LEGACY_THEME_NAME, 'dark');
        const saved = recordSavedUserSettings(server);

        renderApp();

        await waitFor(() =>
            expect(saved).toContainEqual({ 'theme:v1': { value: 'dark' } }),
        );
    });
});
