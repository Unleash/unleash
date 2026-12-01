import { delay, HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, test } from 'vitest';
import { toLocalStorageName } from 'utils/localStorageName';
import { setLocalStorageItem } from 'utils/storage';
import { testServerSetup } from 'utils/testServer';
import { copyLocalValues, SYNC_DONE_KEY } from './copyLocalValues.ts';
import type { UserSettings } from './userSettingsClient.ts';

const server = testServerSetup();

const SETTINGS_PATH = '/api/admin/user/settings';

const NOW = Date.now();

const keys = [
    { key: 'hidden-environments:v1', defaultValue: [] },
    { key: 'project-filter', defaultValue: '' },
    { key: 'theme', defaultValue: 'light' },
];
const HIDDEN_ENVIRONMENTS_NAME = toLocalStorageName('hidden-environments:v1');
const PROJECT_FILTER_NAME = toLocalStorageName('project-filter');
const THEME_NAME = toLocalStorageName('theme');

const SYNC_DONE = { [SYNC_DONE_KEY]: { value: true } };

const recordSaves = ({
    statuses = [],
    onSave = () => {},
}: {
    statuses?: number[];
    onSave?: () => Promise<void> | void;
} = {}) => {
    const saves: UserSettings[] = [];
    server.use(
        http.put(SETTINGS_PATH, async ({ request }) => {
            const { settings } = (await request.json()) as {
                settings: UserSettings;
            };
            saves.push(settings);
            await onSave();
            return new HttpResponse(null, {
                status: statuses[saves.length - 1] ?? 204,
            });
        }),
    );
    return saves;
};

const copy = (settings: UserSettings = {}) =>
    copyLocalValues({ settings, keys, now: NOW });

describe('copyLocalValues', () => {
    beforeEach(() => {
        window.localStorage.clear();
    });

    test('saves each value to copy on its own, then marks the sync as done', async () => {
        setLocalStorageItem(HIDDEN_ENVIRONMENTS_NAME, ['dev']);
        setLocalStorageItem(THEME_NAME, 'dark');
        const saves = recordSaves();

        await copy();

        expect(saves).toEqual([
            { 'hidden-environments:v1': { value: ['dev'] } },
            { theme: { value: 'dark' } },
            SYNC_DONE,
        ]);
    });

    test('keeps the copied values in local storage', async () => {
        setLocalStorageItem(THEME_NAME, 'dark');
        const stored = window.localStorage.getItem(THEME_NAME);
        recordSaves();

        await copy();

        expect(window.localStorage.getItem(THEME_NAME)).toBe(stored);
    });

    test('marks the sync as done without saving values when there is nothing to copy', async () => {
        setLocalStorageItem(THEME_NAME, 'light');
        const saves = recordSaves();

        await copy();

        expect(saves).toEqual([SYNC_DONE]);
    });

    test('does nothing when the sync is already marked done', async () => {
        setLocalStorageItem(THEME_NAME, 'dark');
        const saves = recordSaves();

        await copy(SYNC_DONE);

        expect(saves).toEqual([]);
    });

    test('copies again when the sync-done setting was removed', async () => {
        setLocalStorageItem(THEME_NAME, 'dark');
        const saves = recordSaves();

        await copy({ [SYNC_DONE_KEY]: { value: null } });

        expect(saves).toEqual([{ theme: { value: 'dark' } }, SYNC_DONE]);
    });

    test('saves one value at a time', async () => {
        setLocalStorageItem(HIDDEN_ENVIRONMENTS_NAME, ['dev']);
        setLocalStorageItem(THEME_NAME, 'dark');
        let savesInFlight = 0;
        let mostSavesInFlight = 0;
        recordSaves({
            onSave: async () => {
                savesInFlight++;
                mostSavesInFlight = Math.max(mostSavesInFlight, savesInFlight);
                await delay(1);
                savesInFlight--;
            },
        });

        await copy();

        expect(mostSavesInFlight).toBe(1);
    });

    test('saves nothing more after a save fails in a way a later try may fix', async () => {
        setLocalStorageItem(HIDDEN_ENVIRONMENTS_NAME, ['dev']);
        setLocalStorageItem(THEME_NAME, 'dark');
        const saves = recordSaves({ statuses: [500] });

        await copy();

        expect(saves).toEqual([
            { 'hidden-environments:v1': { value: ['dev'] } },
        ]);
    });

    test('skips a value the server refuses and copies the rest', async () => {
        setLocalStorageItem(HIDDEN_ENVIRONMENTS_NAME, ['dev']);
        setLocalStorageItem(PROJECT_FILTER_NAME, 'refused');
        setLocalStorageItem(THEME_NAME, 'dark');
        const saves = recordSaves({ statuses: [204, 400] });

        await copy();

        expect(saves).toEqual([
            { 'hidden-environments:v1': { value: ['dev'] } },
            { 'project-filter': { value: 'refused' } },
            { theme: { value: 'dark' } },
            SYNC_DONE,
        ]);
    });

    test('does not copy a value the user changed while the copy was running', async () => {
        setLocalStorageItem(HIDDEN_ENVIRONMENTS_NAME, ['dev']);
        setLocalStorageItem(THEME_NAME, 'dark');
        const saves = recordSaves({
            onSave: () => setLocalStorageItem(THEME_NAME, 'blue'),
        });

        await copy();

        expect(saves).toEqual([
            { 'hidden-environments:v1': { value: ['dev'] } },
            SYNC_DONE,
        ]);
    });
});
