import type { UserSettingSchema } from 'openapi';
import { removeLocalStorageItem, setLocalStorageItem } from 'utils/storage';
import { toLocalStorageName } from 'utils/localStorageName';
import { isServerBackedKey, type ServerBackedKey } from './serverBackedKeys.ts';
import type { UserSettings } from './userSettingsClient.ts';

const timeToLiveUntil = (expiresAt: string | undefined) =>
    expiresAt === undefined ? undefined : Date.parse(expiresAt) - Date.now();

const applyServerSetting = (key: string, setting: UserSettingSchema) => {
    const localStorageName = toLocalStorageName(key);
    if (setting.value === null) {
        removeLocalStorageItem(localStorageName);
        return;
    }
    const timeToLive = timeToLiveUntil(setting.expiresAt);
    if (Number.isNaN(timeToLive)) {
        return;
    }
    setLocalStorageItem(localStorageName, setting.value, timeToLive);
};

export const applyServerSettings = (
    settings: UserSettings,
    serverBackedKeys: ServerBackedKey[],
) => {
    for (const [key, setting] of Object.entries(settings)) {
        if (isServerBackedKey(serverBackedKeys, key)) {
            applyServerSetting(key, setting);
        }
    }
};
