import { useSyncExternalStore } from 'react';
import useMediaQuery from '@mui/material/useMediaQuery';
import { getLocalStorageItem, setLocalStorageItem } from 'utils/storage';
import { lightTheme } from 'themes/theme';
import { darkTheme } from 'themes/dark-theme';
import type { Theme } from '@mui/material/styles';

export type themeMode = 'light' | 'dark' | 'system';

const THEME_KEY = 'unleash-theme';

const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

const readThemeMode = (): themeMode =>
    getLocalStorageItem<themeMode>(THEME_KEY) ?? 'system';

const storeThemeMode = (mode: themeMode) => {
    setLocalStorageItem(THEME_KEY, mode);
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

    // toggle relative to what's currently shown, so it also works from 'system'
    const onSetThemeMode = () =>
        storeThemeMode(resolvedMode === 'dark' ? 'light' : 'dark');

    return {
        resolveTheme,
        onSetThemeMode,
        setThemeMode: storeThemeMode,
        themeMode,
    };
};
