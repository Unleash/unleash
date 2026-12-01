import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { waitFor } from '@testing-library/react';
import { testServerSetup } from 'utils/testServer';
import type { UserSettings } from 'component/userSettings/userSettingsClient';
import { createUserSetting } from './createUserSetting.ts';
import { toLocalStorageName } from './localStorageName.ts';
import { getLocalStorageItem, setLocalStorageItem } from './storage.ts';

const server = testServerSetup();

const KEY = 'testKey';
const SERVER_BACKED_KEY = 'serverBackedKey';
const SETTINGS_PATH = '/api/admin/user/settings';

const storedValue = () => getLocalStorageItem(toLocalStorageName(KEY));

const recordSavedSettings = () => {
    const saved: UserSettings[] = [];
    server.use(
        http.put(SETTINGS_PATH, async ({ request }) => {
            const { settings } = (await request.json()) as {
                settings: UserSettings;
            };
            saved.push(settings);
            return new HttpResponse(null, { status: 204 });
        }),
    );
    return saved;
};

describe('createUserSetting', () => {
    beforeEach(() => {
        window.localStorage.clear();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('starts from the default value without storing it', () => {
        const { value } = createUserSetting<string>(KEY, 'defaultValue', {
            isServerBacked: true,
        });

        expect(value).toBe('defaultValue');
        expect(storedValue()).toBeUndefined();
    });

    it('starts from the value in local storage when there is one', () => {
        setLocalStorageItem(toLocalStorageName(KEY), 'storedValue');

        const { value } = createUserSetting<string>(KEY, 'defaultValue', {
            isServerBacked: false,
        });

        expect(value).toBe('storedValue');
    });

    it('stores a set value only in local storage when not server backed', async () => {
        const saved = recordSavedSettings();
        const { setValue } = createUserSetting<string>(KEY, 'defaultValue', {
            isServerBacked: false,
        });

        const serverBackedSetting = createUserSetting<string>(
            SERVER_BACKED_KEY,
            'defaultValue',
            { isServerBacked: true },
        );

        const returned = setValue('updatedValue');
        serverBackedSetting.setValue('serverBackedValue');

        expect(returned).toBe('updatedValue');
        expect(storedValue()).toBe('updatedValue');
        await waitFor(() =>
            expect(saved).toEqual([
                { [SERVER_BACKED_KEY]: { value: 'serverBackedValue' } },
            ]),
        );
    });

    it('also saves a set value on the server when server backed', async () => {
        const saved = recordSavedSettings();
        const { setValue } = createUserSetting<string>(KEY, 'defaultValue', {
            isServerBacked: true,
        });

        setValue('updatedValue');

        expect(storedValue()).toBe('updatedValue');
        await waitFor(() =>
            expect(saved).toEqual([{ [KEY]: { value: 'updatedValue' } }]),
        );
    });

    it('sends the expiry time to the server when the setting has a time to live', async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
        const saved = recordSavedSettings();
        const { setValue } = createUserSetting<string>(KEY, 'defaultValue', {
            isServerBacked: true,
            timeToLive: 60_000,
        });

        setValue('updatedValue');

        await waitFor(() =>
            expect(saved).toEqual([
                {
                    [KEY]: {
                        value: 'updatedValue',
                        expiresAt: '2026-01-01T00:01:00.000Z',
                    },
                },
            ]),
        );
    });

    it('keeps the value in local storage until its time to live has passed', () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
        const { setValue } = createUserSetting<string>(KEY, 'defaultValue', {
            isServerBacked: false,
            timeToLive: 60_000,
        });

        setValue('updatedValue');

        vi.setSystemTime(new Date('2026-01-01T00:00:59.999Z'));
        expect(storedValue()).toBe('updatedValue');
        vi.setSystemTime(new Date('2026-01-01T00:01:00.001Z'));
        expect(storedValue()).toBeUndefined();
    });

    it('applies an updater function to the default value when nothing is stored', () => {
        const { setValue } = createUserSetting<string[]>(KEY, ['default'], {
            isServerBacked: false,
        });

        const returned = setValue((previous) => [...previous, 'first']);

        expect(returned).toEqual(['default', 'first']);
        expect(storedValue()).toEqual(['default', 'first']);
    });

    it('applies each updater function to the latest stored value', () => {
        const { setValue } = createUserSetting<string[]>(KEY, [], {
            isServerBacked: false,
        });

        setValue((previous) => [...previous, 'first']);
        setValue((previous) => [...previous, 'second']);

        expect(storedValue()).toEqual(['first', 'second']);
    });
});
