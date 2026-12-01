import { ADMIN_TOKEN_USER, SYSTEM_USER } from '../../types/core.js';
import NoAuthUser from '../../types/no-auth-user.js';
import { BadDataError } from '../../error/index.js';
import { FakeUserSettingsStore } from './fake-user-settings-store.js';
import {
    MAX_KEY_LENGTH,
    UserSettingsService,
} from './user-settings-service.js';

const user = { id: 7, isAPI: false };
const now = new Date('2026-11-25T12:00:00.000Z');

const setup = () => {
    const userSettingsStore = new FakeUserSettingsStore(() => now);
    const userSettingsService = new UserSettingsService(userSettingsStore);
    return { userSettingsStore, userSettingsService };
};

test('saves every key it is given, with its expiry', async () => {
    const { userSettingsStore, userSettingsService } = setup();

    await userSettingsService.saveSettings(user, {
        'unleash-theme': { value: 'dark' },
        'feedback-module-survey-grace:v1': {
            value: true,
            expiresAt: '2026-12-01T12:00:00.000Z',
        },
    });

    expect(userSettingsStore.getRows(user.id)).toEqual([
        { key: 'unleash-theme', value: 'dark', expiresAt: null },
        {
            key: 'feedback-module-survey-grace:v1',
            value: true,
            expiresAt: new Date('2026-12-01T12:00:00.000Z'),
        },
    ]);
});

test('overwrites the keys it is given and leaves the other keys untouched', async () => {
    const { userSettingsStore, userSettingsService } = setup();
    await userSettingsService.saveSettings(user, {
        'unleash-theme': { value: 'dark' },
        'navigation-mode:v1': { value: 'compact' },
    });

    await userSettingsService.saveSettings(user, {
        'unleash-theme': { value: 'light' },
    });

    expect(userSettingsStore.getRows(user.id)).toEqual([
        { key: 'unleash-theme', value: 'light', expiresAt: null },
        { key: 'navigation-mode:v1', value: 'compact', expiresAt: null },
    ]);
});

test('keeps an entry whose value is null', async () => {
    const { userSettingsStore, userSettingsService } = setup();
    await userSettingsService.saveSettings(user, {
        'unleash-theme': { value: 'dark' },
    });

    await userSettingsService.saveSettings(user, {
        'unleash-theme': { value: null },
    });

    expect(userSettingsStore.getRows(user.id)).toEqual([
        { key: 'unleash-theme', value: null, expiresAt: null },
    ]);
});

test.each([
    ['the admin token user', ADMIN_TOKEN_USER],
    ['none authentication', new NoAuthUser()],
    ['the system user', SYSTEM_USER],
    ['an API caller even if it carries a user id', { id: 7, isAPI: true }],
])('drops a save made with %s', async (_, caller) => {
    const { userSettingsStore, userSettingsService } = setup();

    await userSettingsService.saveSettings(caller, {
        'unleash-theme': { value: 'dark' },
    });

    expect(userSettingsStore.getRows(caller.id)).toEqual([]);
});

test('loads the settings it saved', async () => {
    const { userSettingsService } = setup();
    const settings = {
        'unleash-theme': { value: 'dark' },
        'feedback-module-survey-grace:v1': {
            value: true,
            expiresAt: '2026-12-01T12:00:00.000Z',
        },
    };
    await userSettingsService.saveSettings(user, settings);

    expect(await userSettingsService.getSettings(user)).toEqual(settings);
});

test('loads an entry whose value is null', async () => {
    const { userSettingsService } = setup();
    await userSettingsService.saveSettings(user, {
        'navigation-mode:v1': { value: null },
    });

    expect(await userSettingsService.getSettings(user)).toEqual({
        'navigation-mode:v1': { value: null },
    });
});

test.each([
    ['the admin token user', ADMIN_TOKEN_USER],
    ['none authentication', new NoAuthUser()],
    ['the system user', SYSTEM_USER],
    ['an API caller even if it carries a user id', { id: 7, isAPI: true }],
])('loads empty settings for %s', async (_, caller) => {
    const { userSettingsStore, userSettingsService } = setup();
    await userSettingsStore.upsert(caller.id, [
        { key: 'unleash-theme', value: 'dark', expiresAt: null },
    ]);

    expect(await userSettingsService.getSettings(caller)).toEqual({});
});

test('accepts a key at the length limit', async () => {
    const { userSettingsStore, userSettingsService } = setup();
    const key = 'k'.repeat(MAX_KEY_LENGTH);

    await userSettingsService.saveSettings(user, { [key]: { value: 'dark' } });

    expect(userSettingsStore.getRows(user.id)).toEqual([
        { key, value: 'dark', expiresAt: null },
    ]);
});

test('refuses a save with a key over the length limit and changes nothing', async () => {
    const { userSettingsStore, userSettingsService } = setup();
    await userSettingsService.saveSettings(user, {
        'unleash-theme': { value: 'dark' },
    });

    await expect(
        userSettingsService.saveSettings(user, {
            'unleash-theme': { value: 'light' },
            ['k'.repeat(MAX_KEY_LENGTH + 1)]: { value: 'dark' },
        }),
    ).rejects.toThrow(BadDataError);

    expect(userSettingsStore.getRows(user.id)).toEqual([
        { key: 'unleash-theme', value: 'dark', expiresAt: null },
    ]);
});

test('refuses a key over the length limit even from a caller whose saves are dropped', async () => {
    const { userSettingsService } = setup();

    await expect(
        userSettingsService.saveSettings(new NoAuthUser(), {
            ['k'.repeat(MAX_KEY_LENGTH + 1)]: { value: 'dark' },
        }),
    ).rejects.toThrow(BadDataError);
});
