import { dequal } from 'dequal';
import { readLocalValues, writeLocalValueIfAbsent } from './readLocalValues.ts';
import {
    type LocalValues,
    selectUnsyncedValues,
} from './selectUnsyncedValues.ts';
import type { ServerBackedKey } from './serverBackedKeys.ts';
import { saveSettings, type UserSettings } from './userSettingsClient.ts';

// Once set, the copy never runs again for the user. To copy keys added
// later, bump the version so every user copies once more.
export const SYNC_DONE_KEY = 'user-settings-sync-done:v1';

type CopyLocalValuesInput = {
    settings: UserSettings;
    keys: ServerBackedKey[];
    now: number;
};

type CopyResult = 'copied' | 'interrupted';

const isSyncDone = (settings: UserSettings) =>
    settings[SYNC_DONE_KEY]?.value === true;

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
    if (isSyncDone(settings)) {
        return;
    }
    const localValues: LocalValues = readLocalValues(keys);
    const unsyncedValues = selectUnsyncedValues({
        localValues,
        settings,
        keys,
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
    await saveSettings({ [SYNC_DONE_KEY]: { value: true } });
};
