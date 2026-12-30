import { beforeEach, describe, expect, test } from 'vitest';
import { toLocalStorageName } from './localStorageName.ts';
import { readUserSetting } from './readUserSetting.ts';
import { setLocalStorageItem } from './storage.ts';

const KEY = 'read-setting:v1';
const LEGACY_NAME = 'legacy-setting';
const setting = { key: KEY, legacyLocalStorageName: LEGACY_NAME };

describe('readUserSetting', () => {
    beforeEach(() => {
        window.localStorage.clear();
    });

    test('reads the value stored under the name of the key', () => {
        setLocalStorageItem(toLocalStorageName(KEY), 'own');

        expect(readUserSetting({ key: KEY })).toBe('own');
    });

    test('prefers the name of the key over the legacy name', () => {
        setLocalStorageItem(toLocalStorageName(KEY), 'own');
        setLocalStorageItem(LEGACY_NAME, 'legacy');

        expect(readUserSetting(setting)).toBe('own');
    });

    test.each([
        false,
        '',
        null,
    ])('prefers a stored %j over the legacy value', (value) => {
        setLocalStorageItem(toLocalStorageName(KEY), value);
        setLocalStorageItem(LEGACY_NAME, 'legacy');

        expect(readUserSetting(setting)).toBe(value);
    });

    test('falls back to the legacy name', () => {
        setLocalStorageItem(LEGACY_NAME, 'legacy');

        expect(readUserSetting(setting)).toBe('legacy');
    });

    test('has no value when nothing is stored', () => {
        expect(readUserSetting(setting)).toBeUndefined();
    });
});
