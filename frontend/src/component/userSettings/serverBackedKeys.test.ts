import { describe, expect, test } from 'vitest';
import {
    findServerBackedKey,
    isServerBackedKey,
    serverBackedKeys,
} from './serverBackedKeys.ts';

const withoutDefaults = (keys: (string | RegExp)[]) =>
    keys.map((key) => ({ key, defaultValue: undefined }));

describe('isServerBackedKey', () => {
    test('matches an exact key name', () => {
        expect(
            isServerBackedKey(
                withoutDefaults(['navigation-mode:v1']),
                'navigation-mode:v1',
            ),
        ).toBe(true);
    });

    test('does not match a key that only contains an exact key name', () => {
        expect(
            isServerBackedKey(
                withoutDefaults(['navigation-mode:v1']),
                'navigation-mode:v10',
            ),
        ).toBe(false);
    });

    test('matches a parametrised key with a pattern', () => {
        expect(
            isServerBackedKey(
                withoutDefaults([/onboarding-flow:v2-.+/]),
                'onboarding-flow:v2-default',
            ),
        ).toBe(true);
    });

    test('does not match a key outside the pattern', () => {
        expect(
            isServerBackedKey(
                withoutDefaults([/onboarding-flow:v2-.+/]),
                'onboarding-flow:v2-',
            ),
        ).toBe(false);
    });

    test('matches when any of the keys matches', () => {
        expect(
            isServerBackedKey(
                withoutDefaults(['navigation-mode:v1', /event-log-project:.+/]),
                'event-log-project:default',
            ),
        ).toBe(true);
    });

    test('matches nothing when there are no keys', () => {
        expect(
            isServerBackedKey(withoutDefaults([]), 'navigation-mode:v1'),
        ).toBe(false);
    });

    test('matches the same key on repeated checks against a pattern with the global flag', () => {
        const keys = withoutDefaults([/^event-log-project:.+$/g]);

        expect(isServerBackedKey(keys, 'event-log-project:default')).toBe(true);
        expect(isServerBackedKey(keys, 'event-log-project:default')).toBe(true);
    });

    test('matches a pattern against the whole key', () => {
        expect(
            isServerBackedKey(
                withoutDefaults([/event-log-project:.+/]),
                'old-event-log-project:default',
            ),
        ).toBe(false);
    });
});

describe('findServerBackedKey', () => {
    const navigationMode = { key: 'navigation-mode:v1', defaultValue: 'side' };
    const eventLogProject = {
        key: /event-log-project:.+/,
        defaultValue: { type: 'all' },
    };
    const keys = [navigationMode, eventLogProject];

    test('finds the key with an exact name', () => {
        expect(findServerBackedKey(keys, 'navigation-mode:v1')).toBe(
            navigationMode,
        );
    });

    test('finds the key whose pattern matches', () => {
        expect(findServerBackedKey(keys, 'event-log-project:default')).toBe(
            eventLogProject,
        );
    });

    test('finds nothing for a key that is not server backed', () => {
        expect(findServerBackedKey(keys, 'local-only')).toBeUndefined();
    });
});

describe('serverBackedKeys', () => {
    const keyNames = serverBackedKeys.flatMap(({ key }) =>
        typeof key === 'string' ? [key] : [],
    );

    test('has no key listed twice', () => {
        const keys = serverBackedKeys.map(({ key }) => String(key));

        expect(new Set(keys).size).toBe(keys.length);
    });

    test.each(keyNames)('has only one entry matching %s', (keyName) => {
        const matchingEntries = serverBackedKeys.filter((entry) =>
            isServerBackedKey([entry], keyName),
        );

        expect(matchingEntries).toHaveLength(1);
    });
});
