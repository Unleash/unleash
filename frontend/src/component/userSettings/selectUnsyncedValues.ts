import { dequal } from 'dequal';
import { toStoredForm } from 'utils/storage';
import type { ServerBackedKey } from './serverBackedKeys.ts';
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
    for (const { key, defaultValue } of keys) {
        const localValue = localValues[key];
        if (
            localValue === undefined ||
            Object.hasOwn(settings, key) ||
            dequal(localValue.value, toStoredForm(defaultValue)) ||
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
