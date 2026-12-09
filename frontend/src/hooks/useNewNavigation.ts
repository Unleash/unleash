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

type StoredFlag = ReturnType<typeof storedFlag>;

const useStoredFlag = (flag: StoredFlag) =>
    useSyncExternalStore(subscribe, flag.read);

const { newNavigation } = serverBackedSettings;

const storedOptIn = storedFlag(newNavigation.optIn);
const storedOptInPopupDismissed = storedFlag(newNavigation.optInPopupDismissed);
const storedSwitchBackPopupDismissed = storedFlag(
    newNavigation.switchBackPopupDismissed,
);

// "Later" hides the opt-in popup only until the browser session ends, so it
// lives in sessionStorage instead of the local storage or backend settings
const OPT_IN_POPUP_POSTPONED_KEY = `${basePath}:new-navigation-popup-postponed:sessionStorage`;

const storedOptInPopupPostponed = {
    read: () =>
        getSessionStorageItem<boolean>(OPT_IN_POPUP_POSTPONED_KEY) === true,
    set: () => {
        setSessionStorageItem(OPT_IN_POPUP_POSTPONED_KEY, true);
        notify();
    },
};

export const setNewNavigationEnabled = (
    enabled: boolean,
    options: ServerBackedOption,
) => {
    if (enabled) {
        storedOptInPopupDismissed.set(true, options);
    }
    storedOptIn.set(enabled, options);
};

type NewNavigationState = 'unavailable' | 'classic' | 'new';

export const useNewNavigation = () => {
    const available = Boolean(useUiFlag('improvedSidebarNavigation'));
    const isServerBacked = Boolean(useUiFlag('userSettings'));
    const optedIn = useStoredFlag(storedOptIn);
    const optInPopupDismissed = useStoredFlag(storedOptInPopupDismissed);
    const switchBackPopupDismissed = useStoredFlag(
        storedSwitchBackPopupDismissed,
    );
    const optInPopupPostponed = useSyncExternalStore(
        subscribe,
        storedOptInPopupPostponed.read,
    );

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
        postponeOptInPopup: storedOptInPopupPostponed.set,
        dismissOptInPopup: () =>
            storedOptInPopupDismissed.set(true, { isServerBacked }),
        showSwitchBackPopup: navigation === 'new' && !switchBackPopupDismissed,
        dismissSwitchBackPopup: () =>
            storedSwitchBackPopupDismissed.set(true, { isServerBacked }),
    };
};
