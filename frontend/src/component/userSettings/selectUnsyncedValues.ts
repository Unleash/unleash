import { dequal } from 'dequal';
import { toStoredForm } from 'utils/storage';
import {
    findServerBackedKey,
    type ServerBackedKey,
} from './serverBackedKeys.ts';
import type { UserSettings } from './userSettingsClient.ts';

export type LocalValue = {
    value: unknown;
    expiry: number | null;
};

export type LocalValues = Partial<Record<string, LocalValue>>;

type SelectUnsyncedValuesInput = {
    localValues: LocalValues;
    settings: UserSettings;
    keys: ServerBackedKey[];
    now: number;
};

const hasExpired = ({ expiry }: LocalValue, now: number) =>
    expiry !== null && now > expiry;

const expiresAtOf = ({ expiry }: LocalValue) =>
    expiry === null ? undefined : new Date(expiry).toISOString();

export const selectUnsyncedValues = ({
    localValues,
    settings,
    keys,
    now,
}: SelectUnsyncedValuesInput): UserSettings => {
    const unsyncedValues: UserSettings = {};
    for (const [key, localValue] of Object.entries(localValues)) {
        const serverBackedKey = findServerBackedKey(keys, key);
        if (
            localValue === undefined ||
            serverBackedKey === undefined ||
            Object.hasOwn(settings, key) ||
            dequal(
                localValue.value,
                toStoredForm(serverBackedKey.defaultValue),
            ) ||
            hasExpired(localValue, now)
        ) {
            continue;
        }
        unsyncedValues[key] = {
            value: localValue.value,
            expiresAt: expiresAtOf(localValue),
        };
    }
    return unsyncedValues;
};
