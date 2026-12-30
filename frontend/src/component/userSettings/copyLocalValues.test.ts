import { delay, HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { toLocalStorageName } from 'utils/localStorageName';
import { setLocalStorageItem } from 'utils/storage';
import { testServerSetup } from 'utils/testServer';
import { copyLocalValues, SYNCED_KEYS_KEY } from './copyLocalValues.ts';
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

const synced = (...syncedKeys: string[]) => ({
    [SYNCED_KEYS_KEY]: { value: syncedKeys },
});
const ALL_SYNCED = synced('hidden-environments:v1', 'project-filter', 'theme');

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

    test('saves each value to copy on its own, then the list of synced keys', async () => {
        setLocalStorageItem(HIDDEN_ENVIRONMENTS_NAME, ['dev']);
        setLocalStorageItem(THEME_NAME, 'dark');
        const saves = recordSaves();

        await copy();

        expect(saves).toEqual([
            { 'hidden-environments:v1': { value: ['dev'] } },
            { theme: { value: 'dark' } },
            ALL_SYNCED,
        ]);
    });

    test('keeps the copied values in local storage', async () => {
        setLocalStorageItem(THEME_NAME, 'dark');
        const stored = window.localStorage.getItem(THEME_NAME);
        recordSaves();

        await copy();

        expect(window.localStorage.getItem(THEME_NAME)).toBe(stored);
    });

    test('saves only the list of synced keys when there is nothing to copy', async () => {
        setLocalStorageItem(THEME_NAME, 'light');
        const saves = recordSaves();

        await copy();

        expect(saves).toEqual([ALL_SYNCED]);
    });

    test('does not overwrite a value already on the server', async () => {
        setLocalStorageItem(THEME_NAME, 'dark');
        const saves = recordSaves();

        await copy({ theme: { value: 'blue' } });

        expect(saves).toEqual([ALL_SYNCED]);
    });

    test('does nothing when every key is listed as synced', async () => {
        setLocalStorageItem(THEME_NAME, 'dark');
        const saves = recordSaves();

        await copy(ALL_SYNCED);

        expect(saves).toEqual([]);
    });

    test.each([
        { list: 'was removed', value: null },
        { list: 'is not a list', value: true },
    ])('copies every key again when the list of synced keys $list', async ({
        value,
    }) => {
        setLocalStorageItem(THEME_NAME, 'dark');
        const saves = recordSaves();

        await copy({ [SYNCED_KEYS_KEY]: { value } });

        expect(saves).toEqual([{ theme: { value: 'dark' } }, ALL_SYNCED]);
    });

    test('copies only the keys missing from the list, then saves the full list', async () => {
        setLocalStorageItem(HIDDEN_ENVIRONMENTS_NAME, ['dev']);
        setLocalStorageItem(THEME_NAME, 'dark');
        const saves = recordSaves();

        await copy(
            synced('hidden-environments:v1', 'project-filter', 'retired:v1'),
        );

        expect(saves).toEqual([{ theme: { value: 'dark' } }, ALL_SYNCED]);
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
            ALL_SYNCED,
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
            ALL_SYNCED,
        ]);
    });

    describe('with a key registered as a pattern', () => {
        const pattern = /columns-.+:v1/;
        const keysWithPattern = [{ key: pattern, defaultValue: [] }];
        const copyWithPattern = (settings: UserSettings = {}) =>
            copyLocalValues({ settings, keys: keysWithPattern, now: NOW });

        beforeEach(() => {
            setLocalStorageItem(toLocalStorageName('columns-flags:v1'), ['a']);
            setLocalStorageItem(toLocalStorageName('columns-users:v1'), ['b']);
        });

        test('lists a pattern once, however many values match it', async () => {
            const saves = recordSaves();

            await copyWithPattern();

            expect(saves).toEqual([
                { 'columns-flags:v1': { value: ['a'] } },
                { 'columns-users:v1': { value: ['b'] } },
                synced(String(pattern)),
            ]);
        });

        test('sends nothing when the pattern is listed as synced', async () => {
            const saves = recordSaves();

            await copyWithPattern(synced(String(pattern)));

            expect(saves).toEqual([]);
        });
    });

    describe('with a legacy local storage name', () => {
        const LEGACY_THEME_NAME = 'unleash-theme';
        const keysWithLegacyName = [
            {
                key: 'theme',
                defaultValue: 'light',
                legacyLocalStorageName: LEGACY_THEME_NAME,
            },
        ];
        const copyWithLegacyName = () =>
            copyLocalValues({
                settings: {},
                keys: keysWithLegacyName,
                now: NOW,
            });

        test('saves the legacy value under the key, then stores it under the key name', async () => {
            setLocalStorageItem(LEGACY_THEME_NAME, 'dark', 60_000);
            const legacyItem = window.localStorage.getItem(LEGACY_THEME_NAME);
            const saves = recordSaves();

            await copyWithLegacyName();

            expect(saves).toEqual([
                {
                    theme: {
                        value: 'dark',
                        expiresAt: expect.any(String),
                    },
                },
                synced('theme'),
            ]);
            expect(window.localStorage.getItem(THEME_NAME)).toBe(legacyItem);
        });

        test('keeps the value under the legacy name', async () => {
            setLocalStorageItem(LEGACY_THEME_NAME, 'dark');
            const legacyItem = window.localStorage.getItem(LEGACY_THEME_NAME);
            recordSaves();

            await copyWithLegacyName();

            expect(window.localStorage.getItem(LEGACY_THEME_NAME)).toBe(
                legacyItem,
            );
        });

        test('keeps a value the user stores under the key name while the legacy value is saved', async () => {
            setLocalStorageItem(LEGACY_THEME_NAME, 'dark');
            recordSaves({
                onSave: vi
                    .fn()
                    .mockImplementationOnce(() =>
                        setLocalStorageItem(THEME_NAME, 'blue'),
                    ),
            });

            await copyWithLegacyName();

            expect(window.localStorage.getItem(THEME_NAME)).toBe(
                JSON.stringify({ value: 'blue', expiry: null }),
            );
        });

        test('does not store a legacy value the user changed while it was saved', async () => {
            setLocalStorageItem(LEGACY_THEME_NAME, 'dark');
            recordSaves({
                onSave: () => setLocalStorageItem(LEGACY_THEME_NAME, 'blue'),
            });

            await copyWithLegacyName();

            expect(window.localStorage.getItem(THEME_NAME)).toBe(null);
        });

        test('leaves a value already stored under the key name as it is', async () => {
            const storedItem = JSON.stringify(
                { value: 'blue', expiry: null },
                null,
                2,
            );
            window.localStorage.setItem(THEME_NAME, storedItem);
            setLocalStorageItem(LEGACY_THEME_NAME, 'dark');
            recordSaves();

            await copyWithLegacyName();

            expect(window.localStorage.getItem(THEME_NAME)).toBe(storedItem);
        });

        test('does not store the value under the key name when the save fails', async () => {
            setLocalStorageItem(LEGACY_THEME_NAME, 'dark');
            recordSaves({ statuses: [500] });

            await copyWithLegacyName();

            expect(window.localStorage.getItem(THEME_NAME)).toBe(null);
        });

        test('does not store the value under the key name when the server refuses it', async () => {
            setLocalStorageItem(LEGACY_THEME_NAME, 'dark');
            recordSaves({ statuses: [400] });

            await copyWithLegacyName();

            expect(window.localStorage.getItem(THEME_NAME)).toBe(null);
        });
    });
});
