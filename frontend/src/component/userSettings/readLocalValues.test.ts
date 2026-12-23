import { beforeEach, describe, expect, test } from 'vitest';
import { toLocalStorageName } from 'utils/localStorageName';
import { setLocalStorageItem } from 'utils/storage';
import { readLocalValues } from './readLocalValues.ts';

const ONE_HOUR = 60 * 60 * 1_000;

const keys = [
    { key: 'hidden-environments:v1', defaultValue: [] },
    { key: 'theme', defaultValue: 'light' },
    { key: /event-log-project:.+/, defaultValue: {} },
];
const HIDDEN_ENVIRONMENTS_NAME = toLocalStorageName('hidden-environments:v1');
const THEME_NAME = toLocalStorageName('theme');

describe('readLocalValues', () => {
    beforeEach(() => {
        window.localStorage.clear();
    });

    test('reads each key with its value and expiry', () => {
        setLocalStorageItem(HIDDEN_ENVIRONMENTS_NAME, ['dev']);
        setLocalStorageItem(THEME_NAME, 'dark', ONE_HOUR);

        expect(readLocalValues(keys)).toEqual({
            'hidden-environments:v1': { value: ['dev'], expiry: null },
            theme: { value: 'dark', expiry: expect.any(Number) },
        });
    });

    test('reads an expired value without removing it', () => {
        window.localStorage.setItem(
            THEME_NAME,
            JSON.stringify({ value: 'dark', expiry: 1 }),
        );

        expect(readLocalValues(keys).theme).toEqual({
            value: 'dark',
            expiry: 1,
        });
        expect(window.localStorage.getItem(THEME_NAME)).not.toBe(null);
    });

    test('keeps a stored set in its stored form', () => {
        setLocalStorageItem(THEME_NAME, new Set(['a']));

        expect(readLocalValues(keys).theme).toEqual({
            value: { dataType: 'Set', value: ['a'] },
            expiry: null,
        });
    });

    test('reads a missing item as no value', () => {
        expect(readLocalValues(keys).theme).toBeUndefined();
    });

    test('reads an unparsable item as no value', () => {
        window.localStorage.setItem(THEME_NAME, 'not json');

        expect(readLocalValues(keys).theme).toBeUndefined();
    });

    test('reads an item without a value and expiry as no value', () => {
        window.localStorage.setItem(THEME_NAME, JSON.stringify(['dev']));

        expect(readLocalValues(keys).theme).toBeUndefined();
    });

    test('reads an item with a null value as no value', () => {
        window.localStorage.setItem(
            THEME_NAME,
            JSON.stringify({ value: null, expiry: null }),
        );

        expect(readLocalValues(keys).theme).toBeUndefined();
    });

    test('reads an item without a value as no value', () => {
        window.localStorage.setItem(
            THEME_NAME,
            JSON.stringify({ expiry: null }),
        );

        expect(readLocalValues(keys).theme).toBeUndefined();
    });

    test('reads an item with an expiry out of the date range as no value', () => {
        window.localStorage.setItem(
            THEME_NAME,
            JSON.stringify({ value: 'dark', expiry: 1e20 }),
        );

        expect(readLocalValues(keys).theme).toBeUndefined();
    });

    test('reads an item with an expiry that is not a time as no value', () => {
        window.localStorage.setItem(
            THEME_NAME,
            JSON.stringify({ value: 'dark', expiry: 'soon' }),
        );

        expect(readLocalValues(keys).theme).toBeUndefined();
    });

    test('reads every key matching a pattern', () => {
        setLocalStorageItem(toLocalStorageName('event-log-project:default'), {
            type: 'default',
        });
        setLocalStorageItem(toLocalStorageName('event-log-project:other'), {
            type: 'other',
        });

        expect(readLocalValues(keys)).toEqual({
            'event-log-project:default': {
                value: { type: 'default' },
                expiry: null,
            },
            'event-log-project:other': {
                value: { type: 'other' },
                expiry: null,
            },
        });
    });

    test('ignores local storage items that are not on the key list', () => {
        setLocalStorageItem(THEME_NAME, 'dark');
        setLocalStorageItem(toLocalStorageName('local-only'), 'x');

        expect(Object.keys(readLocalValues(keys))).toEqual(['theme']);
    });

    test('ignores local storage items that are not named by this app', () => {
        setLocalStorageItem('theme', 'dark');

        expect(readLocalValues(keys)).toEqual({});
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

        test('reads the value under the legacy name for the key', () => {
            setLocalStorageItem(LEGACY_THEME_NAME, 'dark');

            expect(readLocalValues(keysWithLegacyName)).toEqual({
                theme: { value: 'dark', expiry: null },
            });
        });

        test('prefers the value under the key name', () => {
            setLocalStorageItem(LEGACY_THEME_NAME, 'dark');
            setLocalStorageItem(THEME_NAME, 'blue');

            expect(readLocalValues(keysWithLegacyName).theme).toEqual({
                value: 'blue',
                expiry: null,
            });
        });

        test('reads no legacy value when an unparsable item is stored under the key name', () => {
            setLocalStorageItem(LEGACY_THEME_NAME, 'dark');
            window.localStorage.setItem(THEME_NAME, 'not json');

            expect(readLocalValues(keysWithLegacyName).theme).toBeUndefined();
        });

        test('reads an unparsable legacy item as no value', () => {
            window.localStorage.setItem(LEGACY_THEME_NAME, 'not json');

            expect(readLocalValues(keysWithLegacyName)).toEqual({});
        });
    });
});
