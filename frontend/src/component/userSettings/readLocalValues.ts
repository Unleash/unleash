import { toLocalStorageKey, toLocalStorageName } from 'utils/localStorageName';
import type { LocalValue, LocalValues } from './selectUnsyncedValues.ts';
import { isServerBackedKey, type ServerBackedKey } from './serverBackedKeys.ts';

const isTime = (expiry: unknown) =>
    typeof expiry === 'number' && !Number.isNaN(new Date(expiry).getTime());

const isLocalValue = (item: unknown): item is LocalValue =>
    typeof item === 'object' &&
    item !== null &&
    'value' in item &&
    item.value !== null &&
    'expiry' in item &&
    (item.expiry === null || isTime(item.expiry));

const readStoredForm = (localStorageName: string): LocalValue | undefined => {
    try {
        const storedItem = window.localStorage.getItem(localStorageName);
        if (storedItem === null) {
            return undefined;
        }
        const item: unknown = JSON.parse(storedItem);
        return isLocalValue(item) ? item : undefined;
    } catch {
        return undefined;
    }
};

const storedLocalStorageNames = (): string[] => {
    try {
        return Object.keys(window.localStorage);
    } catch {
        return [];
    }
};

const readValuesUnderKeyNames = (keys: ServerBackedKey[]): LocalValues => {
    const localValues: LocalValues = {};
    for (const localStorageName of storedLocalStorageNames()) {
        const key = toLocalStorageKey(localStorageName);
        if (key !== undefined && isServerBackedKey(keys, key)) {
            localValues[key] = readStoredForm(localStorageName);
        }
    }
    return localValues;
};

const readValuesUnderLegacyNames = (keys: ServerBackedKey[]): LocalValues => {
    const legacyValues: LocalValues = {};
    for (const { key, legacyLocalStorageName } of keys) {
        if (legacyLocalStorageName !== undefined) {
            const legacyValue = readStoredForm(legacyLocalStorageName);
            if (legacyValue !== undefined) {
                legacyValues[key] = legacyValue;
            }
        }
    }
    return legacyValues;
};

export const readLocalValues = (keys: ServerBackedKey[]): LocalValues => ({
    ...readValuesUnderLegacyNames(keys),
    ...readValuesUnderKeyNames(keys),
});

export const writeLocalValueIfAbsent = (
    key: string,
    localValue: LocalValue,
) => {
    try {
        const localStorageName = toLocalStorageName(key);
        if (window.localStorage.getItem(localStorageName) === null) {
            window.localStorage.setItem(
                localStorageName,
                JSON.stringify(localValue),
            );
        }
    } catch {
        // The browser denied access; the value stays under its legacy name.
    }
};
