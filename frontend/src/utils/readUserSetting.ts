import { toLocalStorageName } from './localStorageName.ts';
import { getLocalStorageItem } from './storage.ts';

export type StoredSetting = {
    key: string;
    legacyLocalStorageName?: string;
};

export const readUserSetting = ({
    key,
    legacyLocalStorageName,
}: StoredSetting): unknown => {
    const value = getLocalStorageItem<unknown>(toLocalStorageName(key));
    if (value !== undefined || legacyLocalStorageName === undefined) {
        return value;
    }
    return getLocalStorageItem<unknown>(legacyLocalStorageName);
};
