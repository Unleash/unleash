import { useSyncExternalStore } from 'react';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useUiFlag } from 'hooks/useUiFlag';
import {
    createUserSetting,
    type ServerBackedOption,
} from 'utils/createUserSetting';
import { readUserSetting } from 'utils/readUserSetting';
import { serverBackedSettings } from 'component/userSettings/serverBackedKeys';
import { onServerSettingsApplied } from 'component/userSettings/applyServerSettings';
import { lightTheme } from 'themes/theme';
import { darkTheme } from 'themes/dark-theme';
import type { Theme } from '@mui/material/styles';

export type themeMode = 'light' | 'dark' | 'system';

const { theme } = serverBackedSettings.appearance;

const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    const stopListeningToServerSettings = onServerSettingsApplied(listener);
    return () => {
        listeners.delete(listener);
        stopListeningToServerSettings();
    };
};

const isThemeMode = (value: unknown): value is themeMode =>
    value === 'light' || value === 'dark' || value === 'system';

const readThemeMode = (): themeMode => {
    const storedValue = readUserSetting(theme);
    return isThemeMode(storedValue) ? storedValue : theme.defaultValue;
};

const storeThemeMode = (mode: themeMode, options: ServerBackedOption) => {
    createUserSetting<themeMode>(theme, theme.defaultValue, options).setValue(
        mode,
    );
    for (const listener of listeners) {
        listener();
    }
};

interface IUseThemeModeOutput {
    resolveTheme: () => Theme;
    onSetThemeMode: () => void;
    setThemeMode: (mode: themeMode) => void;
    themeMode: themeMode;
}

export const useThemeMode = (): IUseThemeModeOutput => {
    const isServerBacked = Boolean(useUiFlag('userSettings'));
    const themeMode = useSyncExternalStore(subscribe, readThemeMode);
    const prefersDarkMode = useMediaQuery('(prefers-color-scheme: dark)');

    const resolvedMode: 'light' | 'dark' =
        themeMode === 'system'
            ? prefersDarkMode
                ? 'dark'
                : 'light'
            : themeMode;

    const resolveTheme = (): Theme =>
        resolvedMode === 'dark' ? darkTheme : lightTheme;

    const setThemeMode = (mode: themeMode) =>
        storeThemeMode(mode, { isServerBacked });

    // toggle relative to what's currently shown, so it also works from 'system'
    const onSetThemeMode = () =>
        setThemeMode(resolvedMode === 'dark' ? 'light' : 'dark');

    return {
        resolveTheme,
        onSetThemeMode,
        setThemeMode,
        themeMode,
    };
};
