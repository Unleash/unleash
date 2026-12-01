import { beforeEach, describe, expect, test, vi } from 'vitest';
import { toLocalStorageKey, toLocalStorageName } from './localStorageName.ts';

const mockedFormatPath = vi.hoisted(() => ({ basePath: '' }));

vi.mock('./formatPath.js', () => ({
    get basePath() {
        return mockedFormatPath.basePath;
    },
}));

describe('toLocalStorageName', () => {
    beforeEach(() => {
        mockedFormatPath.basePath = '';
    });

    test('names the key without a prefix when there is no base path', () => {
        expect(toLocalStorageName('hidden-environments:v1')).toBe(
            ':hidden-environments:v1:localStorage:v2',
        );
    });

    test('prefixes the key with the base path', () => {
        mockedFormatPath.basePath = '/unleash';

        expect(toLocalStorageName('hidden-environments:v1')).toBe(
            '/unleash:hidden-environments:v1:localStorage:v2',
        );
    });
});

describe('toLocalStorageKey', () => {
    beforeEach(() => {
        mockedFormatPath.basePath = '';
    });

    test('reads the key back from its local storage name', () => {
        expect(
            toLocalStorageKey(toLocalStorageName('hidden-environments:v1')),
        ).toBe('hidden-environments:v1');
    });

    test('reads the key back from a name with a base path', () => {
        mockedFormatPath.basePath = '/unleash';

        expect(
            toLocalStorageKey(
                '/unleash:hidden-environments:v1:localStorage:v2',
            ),
        ).toBe('hidden-environments:v1');
    });

    test('reads no key from a name under another base path', () => {
        mockedFormatPath.basePath = '/unleash';

        expect(
            toLocalStorageKey('/other:hidden-environments:v1:localStorage:v2'),
        ).toBeUndefined();
    });

    test('reads no key from a name without the local storage suffix', () => {
        expect(toLocalStorageKey(':hidden-environments:v1')).toBeUndefined();
    });

    test('reads no key from a name that holds no key', () => {
        expect(toLocalStorageKey(':localStorage:v2')).toBeUndefined();
    });
});
