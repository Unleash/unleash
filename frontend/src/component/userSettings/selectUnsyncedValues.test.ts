import { describe, expect, test } from 'vitest';
import { selectUnsyncedValues } from './selectUnsyncedValues.ts';

const NOW = Date.parse('2026-11-30T12:00:00.000Z');
const ONE_SECOND = 1_000;
const GRACE_PERIOD_END = '2026-12-07T12:00:00.000Z';

const keys = [
    { key: 'hidden-environments:v1', defaultValue: [] },
    { key: 'theme', defaultValue: 'light' },
    { key: 'survey-grace:v1', defaultValue: '' },
    { key: 'answered-surveys:v1', defaultValue: new Set() },
    { key: /event-log-project:.+/, defaultValue: { type: 'all' } },
];

const select = ({
    localValues = {},
    settings = {},
}: Partial<Parameters<typeof selectUnsyncedValues>[0]>) =>
    selectUnsyncedValues({ localValues, settings, keys, now: NOW });

describe('selectUnsyncedValues', () => {
    test('copies a value unchanged under the same key, without expiry', () => {
        expect(
            select({
                localValues: {
                    'hidden-environments:v1': {
                        value: ['production'],
                        expiry: null,
                    },
                },
            }),
        ).toEqual({
            'hidden-environments:v1': {
                value: ['production'],
                expiresAt: undefined,
            },
        });
    });

    test('copies a value with an expiry, keeping it as expiresAt', () => {
        expect(
            select({
                localValues: {
                    'survey-grace:v1': {
                        value: 'active',
                        expiry: Date.parse(GRACE_PERIOD_END),
                    },
                },
            }),
        ).toEqual({
            'survey-grace:v1': {
                value: 'active',
                expiresAt: GRACE_PERIOD_END,
            },
        });
    });

    test('does not copy a value equal to its default', () => {
        expect(
            select({
                localValues: {
                    'hidden-environments:v1': { value: [], expiry: null },
                    theme: { value: 'light', expiry: null },
                },
            }),
        ).toEqual({});
    });

    test('does not copy a stored set equal to its default', () => {
        expect(
            select({
                localValues: {
                    'answered-surveys:v1': {
                        value: { dataType: 'Set', value: [] },
                        expiry: null,
                    },
                },
            }),
        ).toEqual({});
    });

    test('copies a value under the key that matches a pattern', () => {
        expect(
            select({
                localValues: {
                    'event-log-project:default': {
                        value: { type: 'feature-created' },
                        expiry: null,
                    },
                },
            }),
        ).toEqual({
            'event-log-project:default': {
                value: { type: 'feature-created' },
                expiresAt: undefined,
            },
        });
    });

    test('does not copy a value equal to the default of its pattern', () => {
        expect(
            select({
                localValues: {
                    'event-log-project:default': {
                        value: { type: 'all' },
                        expiry: null,
                    },
                },
            }),
        ).toEqual({});
    });

    test('does not copy an expired value', () => {
        expect(
            select({
                localValues: {
                    'survey-grace:v1': {
                        value: 'active',
                        expiry: NOW - ONE_SECOND,
                    },
                },
            }),
        ).toEqual({});
    });

    test('does not copy a value the server has a row for', () => {
        expect(
            select({
                localValues: { theme: { value: 'dark', expiry: null } },
                settings: { theme: { value: 'light' } },
            }),
        ).toEqual({});
    });

    test('does not copy a value the server has a removed row for', () => {
        expect(
            select({
                localValues: { theme: { value: 'dark', expiry: null } },
                settings: { theme: { value: null } },
            }),
        ).toEqual({});
    });

    test('does not copy local-only keys', () => {
        expect(
            select({
                localValues: { 'local-only': { value: 'local', expiry: null } },
            }),
        ).toEqual({});
    });

    test('copies only the keys that pass, leaving out the rest', () => {
        expect(
            select({
                localValues: {
                    'hidden-environments:v1': {
                        value: ['production'],
                        expiry: null,
                    },
                    theme: { value: 'dark', expiry: null },
                },
                settings: { theme: { value: 'light' } },
            }),
        ).toEqual({
            'hidden-environments:v1': {
                value: ['production'],
                expiresAt: undefined,
            },
        });
    });
});
