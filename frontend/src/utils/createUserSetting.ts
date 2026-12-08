import { saveUserSetting } from 'component/userSettings/userSettingsClient';
import { toLocalStorageName } from './localStorageName.js';
import { getLocalStorageItem, setLocalStorageItem } from './storage.js';

type Update<T> = T | ((previousValue: T) => T);

export type UserSettingOptions = {
    isServerBacked: boolean;
    timeToLive?: number;
};

export type ServerBackedOption = Pick<UserSettingOptions, 'isServerBacked'>;

export const createUserSetting = <T extends object | string | boolean>(
    key: string,
    defaultValue: T,
    { isServerBacked, timeToLive }: UserSettingOptions,
) => {
    const localStorageName = toLocalStorageName(key);
    const readValue = () =>
        getLocalStorageItem<T>(localStorageName) ?? defaultValue;

    const setValue = (update: Update<T>): T => {
        const nextValue =
            update instanceof Function ? update(readValue()) : update;

        setLocalStorageItem(localStorageName, nextValue, timeToLive);
        if (isServerBacked) {
            void saveUserSetting(key, nextValue, timeToLive);
        }
        return nextValue;
    };

    return { value: readValue(), setValue };
};
