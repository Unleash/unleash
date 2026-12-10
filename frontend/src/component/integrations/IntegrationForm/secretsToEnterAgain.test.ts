import { expect, test } from 'vitest';
import type { AddonParameterSchema } from 'openapi';
import { findSecretsToEnterAgain } from './secretsToEnterAgain.ts';

const parameter = (
    name: string,
    type: string,
    sensitive: boolean,
): AddonParameterSchema => ({
    name,
    displayName: name,
    type,
    required: false,
    sensitive,
});

const definitions = [
    parameter('url', 'url', false),
    parameter('apiKey', 'text', true),
];

const stored = { url: 'https://stored.example.com', apiKey: '*****' };

test.each([
    [
        'a new URL with the key still masked',
        { url: 'https://new.example.com', apiKey: '*****' },
        [{ name: 'apiKey' }],
    ],
    [
        'a new URL with the key entered again',
        { url: 'https://new.example.com', apiKey: 'new-key' },
        [],
    ],
    ['a new URL with the key emptied', { url: 'https://new.example.com' }, []],
    [
        'the stored URL with the key masked',
        { url: 'https://stored.example.com', apiKey: '*****' },
        [],
    ],
    ['the URL masked', { url: '*****', apiKey: '*****' }, []],
])('should find the secrets to enter again for %s', (_, current, expected) => {
    expect(findSecretsToEnterAgain(definitions, stored, current)).toMatchObject(
        expected,
    );
});
