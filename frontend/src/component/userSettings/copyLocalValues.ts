import { dequal } from 'dequal';
import { readLocalValues, writeLocalValueIfAbsent } from './readLocalValues.ts';
import {
    type LocalValues,
    selectUnsyncedValues,
} from './selectUnsyncedValues.ts';
import type { ServerBackedKey } from './serverBackedKeys.ts';
import { saveSettings, type UserSettings } from './userSettingsClient.ts';

export const SYNCED_KEYS_KEY = 'user-settings-synced-keys:v1';

type CopyLocalValuesInput = {
    settings: UserSettings;
    keys: ServerBackedKey[];
    now: number;
};

type CopyResult = 'copied' | 'interrupted';

const readSyncedKeys = (settings: UserSettings): unknown[] => {
    const syncedKeys = settings[SYNCED_KEYS_KEY]?.value;
    return Array.isArray(syncedKeys) ? syncedKeys : [];
};

type SaveOneAtATimeInput = {
    settings: UserSettings;
    isStillLocal: (key: string) => boolean;
    onSaved: (key: string) => void;
};

const saveOneAtATime = async ({
    settings,
    isStillLocal,
    onSaved,
}: SaveOneAtATimeInput): Promise<CopyResult> => {
    for (const [key, setting] of Object.entries(settings)) {
        if (!isStillLocal(key)) {
            continue;
        }
        const saveResult = await saveSettings({ [key]: setting });
        if (saveResult === 'failed') {
            return 'interrupted';
        }
        if (saveResult === 'saved') {
            onSaved(key);
        }
    }
    return 'copied';
};

export const copyLocalValues = async ({
    settings,
    keys,
    now,
}: CopyLocalValuesInput): Promise<void> => {
    const syncedKeys = readSyncedKeys(settings);
    const keysToCopy = keys.filter(
        ({ key }) => !syncedKeys.includes(String(key)),
    );
    if (keysToCopy.length === 0) {
        return;
    }
    const localValues: LocalValues = readLocalValues(keysToCopy);
    const unsyncedValues = selectUnsyncedValues({
        localValues,
        settings,
        keys: keysToCopy,
        now,
    });
    const isStillLocal = (key: string) =>
        dequal(readLocalValues(keys)[key], localValues[key]);
    const storeUnderKeyName = (key: string) => {
        const localValue = localValues[key];
        if (localValue !== undefined && isStillLocal(key)) {
            writeLocalValueIfAbsent(key, localValue);
        }
    };
    const copyResult = await saveOneAtATime({
        settings: unsyncedValues,
        isStillLocal,
        onSaved: storeUnderKeyName,
    });
    if (copyResult === 'interrupted') {
        return;
    }
    await saveSettings({
        [SYNCED_KEYS_KEY]: { value: keys.map(({ key }) => String(key)) },
    });
};
