import { useSyncExternalStore } from 'react';
import { useUiFlag } from 'hooks/useUiFlag';
import {
    createUserSetting,
    type ServerBackedOption,
} from 'utils/createUserSetting';
import { toLocalStorageName } from 'utils/localStorageName';
import { basePath } from 'utils/formatPath';
import {
    getLocalStorageItem,
    getSessionStorageItem,
    setSessionStorageItem,
} from 'utils/storage';
import { serverBackedSettings } from 'component/userSettings/serverBackedKeys';

const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

const notify = () => {
    for (const listener of listeners) {
        listener();
    }
};

type BooleanSetting = { key: string; defaultValue: boolean };

export const readStoredBoolean = ({ key, defaultValue }: BooleanSetting) => {
    const storedValue = getLocalStorageItem<unknown>(toLocalStorageName(key));
    return typeof storedValue === 'boolean' ? storedValue : defaultValue;
};

const storedFlag = (setting: BooleanSetting) => ({
    read: () => readStoredBoolean(setting),
    set: (value: boolean, options: ServerBackedOption) => {
        const { key, defaultValue } = setting;
        createUserSetting<boolean>(key, defaultValue, options).setValue(value);
        notify();
    },
});

const useFlag = (flag: { read: () => boolean }) =>
    useSyncExternalStore(subscribe, flag.read);

const { newNavigation } = serverBackedSettings;

const storedOptIn = storedFlag(newNavigation.optIn);
const storedOptInPopupDismissed = storedFlag(newNavigation.optInPopupDismissed);
const storedSwitchBackPopupDismissed = storedFlag(
    newNavigation.switchBackPopupDismissed,
);

// These flags only last until the browser session ends, so they live in
// sessionStorage instead of the local storage or backend settings
const sessionFlag = (key: string) => {
    const storageKey = `${basePath}:${key}:sessionStorage`;
    return {
        read: () => getSessionStorageItem<boolean>(storageKey) === true,
        set: (value: boolean) => {
            setSessionStorageItem(storageKey, value);
            notify();
        },
    };
};

const storedOptInPopupPostponed = sessionFlag('new-navigation-popup-postponed');
const storedMenuHintPending = sessionFlag('new-navigation-menu-hint');

export const setNewNavigationEnabled = (
    enabled: boolean,
    options: ServerBackedOption,
) => {
    if (enabled) {
        storedOptInPopupDismissed.set(true, options);
    } else {
        storedSwitchBackPopupDismissed.set(true, options);
    }
    storedMenuHintPending.set(false);
    storedOptIn.set(enabled, options);
};

type NewNavigationState = 'unavailable' | 'classic' | 'new';

export const useNewNavigation = () => {
    const available = Boolean(useUiFlag('improvedSidebarNavigation'));
    const isServerBacked = Boolean(useUiFlag('userSettings'));
    const optedIn = useFlag(storedOptIn);
    const optInPopupDismissed = useFlag(storedOptInPopupDismissed);
    const switchBackPopupDismissed = useFlag(storedSwitchBackPopupDismissed);
    const optInPopupPostponed = useFlag(storedOptInPopupPostponed);
    const menuHintPending = useFlag(storedMenuHintPending);

    const navigation: NewNavigationState = !available
        ? 'unavailable'
        : optedIn
          ? 'new'
          : 'classic';

    return {
        navigation,
        setEnabled: (enabled: boolean) =>
            setNewNavigationEnabled(enabled, { isServerBacked }),
        showOptInPopup:
            navigation === 'classic' &&
            !optInPopupDismissed &&
            !optInPopupPostponed,
        postponeOptInPopup: () => storedOptInPopupPostponed.set(true),
        dismissOptInPopup: () => {
            storedOptInPopupDismissed.set(true, { isServerBacked });
            storedMenuHintPending.set(true);
        },
        showSwitchBackPopup: navigation === 'new' && !switchBackPopupDismissed,
        switchBack: () => {
            setNewNavigationEnabled(false, { isServerBacked });
            storedMenuHintPending.set(true);
        },
        dismissSwitchBackPopup: () => {
            storedSwitchBackPopupDismissed.set(true, { isServerBacked });
            storedMenuHintPending.set(true);
        },
        showMenuHint: navigation !== 'unavailable' && menuHintPending,
        dismissMenuHint: () => storedMenuHintPending.set(false),
    };
};
