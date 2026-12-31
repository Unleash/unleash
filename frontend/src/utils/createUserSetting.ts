import {
    saveUserSetting,
    type UserSettingValue,
} from 'component/userSettings/userSettingsClient';
import { toLocalStorageName } from './localStorageName.js';
import { readUserSetting, type StoredSetting } from './readUserSetting.js';
import { removeLocalStorageItem, setLocalStorageItem } from './storage.js';

type Update<T> = T | ((previousValue: T) => T);

export type UserSettingOptions = {
    isServerBacked: boolean;
    timeToLive?: number;
};

export type ServerBackedOption = Pick<UserSettingOptions, 'isServerBacked'>;

export const createUserSetting = <T extends UserSettingValue>(
    setting: StoredSetting,
    defaultValue: T,
    { isServerBacked, timeToLive }: UserSettingOptions,
) => {
    const { key, legacyLocalStorageName } = setting;
    const readValue = () =>
        (readUserSetting(setting) as T | undefined) ?? defaultValue;

    const setValue = (update: Update<T>): T => {
        const nextValue =
            update instanceof Function ? update(readValue()) : update;

        setLocalStorageItem(toLocalStorageName(key), nextValue, timeToLive);
        if (legacyLocalStorageName !== undefined) {
            removeLocalStorageItem(legacyLocalStorageName);
        }
        if (isServerBacked) {
            void saveUserSetting(key, nextValue, timeToLive);
        }
        return nextValue;
    };

    return { value: readValue(), setValue };
};
