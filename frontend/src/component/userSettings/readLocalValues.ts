import type { LocalValue, LocalValues } from './selectUnsyncedValues.ts';
import type { ServerBackedKey } from './serverBackedKeys.ts';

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

export const readLocalValues = (keys: ServerBackedKey[]): LocalValues => {
    const localValues: LocalValues = {};
    for (const { key, localStorageName } of keys) {
        localValues[key] = readStoredForm(localStorageName);
    }
    return localValues;
};
