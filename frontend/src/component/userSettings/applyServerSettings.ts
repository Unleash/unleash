import type { UserSettingSchema } from 'openapi';
import { removeLocalStorageItem, setLocalStorageItem } from 'utils/storage';
import { toLocalStorageName } from 'utils/localStorageName';
import {
    findServerBackedKey,
    type ServerBackedKey,
} from './serverBackedKeys.ts';
import type { UserSettings } from './userSettingsClient.ts';

const appliedListeners = new Set<() => void>();

export const onServerSettingsApplied = (listener: () => void) => {
    appliedListeners.add(listener);
    return () => {
        appliedListeners.delete(listener);
    };
};

const timeToLiveUntil = (expiresAt: string | undefined) =>
    expiresAt === undefined ? undefined : Date.parse(expiresAt) - Date.now();

const applyServerSetting = (
    key: string,
    setting: UserSettingSchema,
    { legacyLocalStorageName }: ServerBackedKey,
) => {
    const localStorageName = toLocalStorageName(key);
    if (setting.value === null) {
        removeLocalStorageItem(localStorageName);
    } else {
        const timeToLive = timeToLiveUntil(setting.expiresAt);
        if (Number.isNaN(timeToLive)) {
            return;
        }
        setLocalStorageItem(localStorageName, setting.value, timeToLive);
    }
    if (legacyLocalStorageName !== undefined) {
        removeLocalStorageItem(legacyLocalStorageName);
    }
};

export const applyServerSettings = (
    settings: UserSettings,
    serverBackedKeys: ServerBackedKey[],
) => {
    for (const [key, setting] of Object.entries(settings)) {
        const serverBackedKey = findServerBackedKey(serverBackedKeys, key);
        if (serverBackedKey !== undefined) {
            applyServerSetting(key, setting, serverBackedKey);
        }
    }
    for (const listener of appliedListeners) {
        listener();
    }
};
