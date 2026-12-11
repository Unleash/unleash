import { expect, test } from 'vitest';
import type { ApiTokenSchema } from 'openapi';
import { buildTokenNotices } from './buildTokenNotices.ts';

const DAY = 24 * 60 * 60 * 1000;

const token = (expiresInDays?: number): ApiTokenSchema => ({
    tokenName: 'checkout',
    type: 'backend',
    projects: ['dx'],
    createdAt: '2026-11-17T10:00:00.000Z',
    expiresAt:
        expiresInDays === undefined
            ? undefined
            : new Date(Date.now() + expiresInDays * DAY).toISOString(),
});

test('counts the working tokens of an environment that expire within 14 days', () => {
    const notices = buildTokenNotices(
        [
            {
                name: 'production',
                linked: true,
                tokens: [token(3), token(13), token(15), token(), token(-1)],
            },
            { name: 'staging', linked: true, tokens: [token(1)] },
        ],
        true,
    );

    expect(notices).toEqual([
        '2 tokens in Production expire within 14 days',
        '1 token in Staging expires within 14 days',
    ]);
});

test('points out an environment whose tokens have all expired', () => {
    const notices = buildTokenNotices(
        [
            {
                name: 'production',
                linked: false,
                tokens: [token(-1), token(-2)],
            },
            { name: 'staging', linked: false, tokens: [token(-1)] },
        ],
        true,
    );

    expect(notices).toEqual([
        'Production has no working token: all 2 have expired',
        'Staging has no working token: its token has expired',
    ]);
});

test('has nothing to say about tokens that keep working, or about no tokens', () => {
    const notices = buildTokenNotices(
        [
            { name: 'production', linked: true, tokens: [token(), token(30)] },
            { name: 'staging', linked: false, tokens: [] },
        ],
        true,
    );

    expect(notices).toEqual([]);
});

test('does not call an environment tokenless when a hidden token may work', () => {
    const notices = buildTokenNotices(
        [
            { name: 'production', linked: false, tokens: [token(-1)] },
            { name: 'staging', linked: true, tokens: [token(3)] },
        ],
        false,
    );

    expect(notices).toEqual(['1 token in Staging expires within 14 days']);
});
