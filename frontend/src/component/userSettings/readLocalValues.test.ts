import { beforeEach, describe, expect, test } from 'vitest';
import { setLocalStorageItem } from 'utils/storage';
import { readLocalValues } from './readLocalValues.ts';
import { createServerBackedKeys } from './serverBackedKeys.ts';

const ONE_HOUR = 60 * 60 * 1_000;

const keys = createServerBackedKeys([
    { key: 'hidden-environments:v1', defaultValue: [] },
    { key: 'theme', defaultValue: 'light' },
]);
const [hiddenEnvironments, theme] = keys;

describe('readLocalValues', () => {
    beforeEach(() => {
        window.localStorage.clear();
    });

    test('reads each key with its value and expiry', () => {
        setLocalStorageItem(hiddenEnvironments.localStorageName, ['dev']);
        setLocalStorageItem(theme.localStorageName, 'dark', ONE_HOUR);

        expect(readLocalValues(keys)).toEqual({
            'hidden-environments:v1': { value: ['dev'], expiry: null },
            theme: { value: 'dark', expiry: expect.any(Number) },
        });
    });

    test('reads an expired value without removing it', () => {
        window.localStorage.setItem(
            theme.localStorageName,
            JSON.stringify({ value: 'dark', expiry: 1 }),
        );

        expect(readLocalValues(keys).theme).toEqual({
            value: 'dark',
            expiry: 1,
        });
        expect(window.localStorage.getItem(theme.localStorageName)).not.toBe(
            null,
        );
    });

    test('keeps a stored set in its stored form', () => {
        setLocalStorageItem(theme.localStorageName, new Set(['a']));

        expect(readLocalValues(keys).theme).toEqual({
            value: { dataType: 'Set', value: ['a'] },
            expiry: null,
        });
    });

    test('reads a missing item as no value', () => {
        expect(readLocalValues(keys).theme).toBeUndefined();
    });

    test('reads an unparsable item as no value', () => {
        window.localStorage.setItem(theme.localStorageName, 'not json');

        expect(readLocalValues(keys).theme).toBeUndefined();
    });

    test('reads an item without a value and expiry as no value', () => {
        window.localStorage.setItem(
            theme.localStorageName,
            JSON.stringify(['dev']),
        );

        expect(readLocalValues(keys).theme).toBeUndefined();
    });

    test('reads an item with a null value as no value', () => {
        window.localStorage.setItem(
            theme.localStorageName,
            JSON.stringify({ value: null, expiry: null }),
        );

        expect(readLocalValues(keys).theme).toBeUndefined();
    });

    test('reads an item without a value as no value', () => {
        window.localStorage.setItem(
            theme.localStorageName,
            JSON.stringify({ expiry: null }),
        );

        expect(readLocalValues(keys).theme).toBeUndefined();
    });

    test('reads an item with an expiry out of the date range as no value', () => {
        window.localStorage.setItem(
            theme.localStorageName,
            JSON.stringify({ value: 'dark', expiry: 1e20 }),
        );

        expect(readLocalValues(keys).theme).toBeUndefined();
    });

    test('reads an item with an expiry that is not a time as no value', () => {
        window.localStorage.setItem(
            theme.localStorageName,
            JSON.stringify({ value: 'dark', expiry: 'soon' }),
        );

        expect(readLocalValues(keys).theme).toBeUndefined();
    });

    test('ignores local storage items that are not on the key list', () => {
        window.localStorage.setItem(
            'local-only',
            JSON.stringify({ value: 'x', expiry: null }),
        );

        expect(Object.keys(readLocalValues(keys))).toEqual([
            'hidden-environments:v1',
            'theme',
        ]);
    });
});
