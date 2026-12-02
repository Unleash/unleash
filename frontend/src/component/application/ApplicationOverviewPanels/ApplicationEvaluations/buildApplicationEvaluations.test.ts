import { expect, test } from 'vitest';
import { buildApplicationEvaluations } from './buildApplicationEvaluations.ts';

const now = Date.parse('2026-12-02T10:30:00.000Z');

test('sums the evaluations in total, per environment and per bucket', () => {
    const result = buildApplicationEvaluations(
        [
            {
                environment: 'development',
                timestamp: '2026-12-02T09:00:00.000Z',
                count: 5,
            },
            {
                environment: 'production',
                timestamp: '2026-12-02T09:00:00.000Z',
                count: 20,
            },
            {
                environment: 'production',
                timestamp: '2026-12-02T10:00:00.000Z',
                count: 10,
            },
        ],
        24,
        now,
    );

    expect(result.total).toBe(35);
    expect(result.environments).toEqual([
        { name: 'production', count: 30 },
        { name: 'development', count: 5 },
    ]);
    expect(result.series.slice(-2)).toEqual([
        { timestamp: Date.parse('2026-12-02T09:00:00.000Z'), count: 25 },
        { timestamp: Date.parse('2026-12-02T10:00:00.000Z'), count: 10 },
    ]);
});

test('fills the hours without evaluations with zero, up to now', () => {
    const { series } = buildApplicationEvaluations(
        [
            {
                environment: 'production',
                timestamp: '2026-12-02T02:00:00.000Z',
                count: 7,
            },
        ],
        24,
        now,
    );

    expect(series).toHaveLength(24);
    expect(series[0].timestamp).toBe(Date.parse('2026-12-01T11:00:00.000Z'));
    expect(series.at(-1)).toEqual({
        timestamp: Date.parse('2026-12-02T10:00:00.000Z'),
        count: 0,
    });
    expect(series.filter(({ count }) => count > 0)).toHaveLength(1);
});

test('fills days beyond 48 hours, lined up with the server days', () => {
    const { series } = buildApplicationEvaluations(
        [
            {
                environment: 'production',
                timestamp: '2026-11-30T23:00:00.000Z',
                count: 7,
            },
        ],
        24 * 7,
        now,
    );

    expect(
        series.map(({ timestamp }) => new Date(timestamp).toISOString()),
    ).toEqual([
        '2026-11-25T23:00:00.000Z',
        '2026-11-26T23:00:00.000Z',
        '2026-11-27T23:00:00.000Z',
        '2026-11-28T23:00:00.000Z',
        '2026-11-29T23:00:00.000Z',
        '2026-11-30T23:00:00.000Z',
        '2026-12-01T23:00:00.000Z',
    ]);
});

test('has nothing to show without evaluations', () => {
    expect(buildApplicationEvaluations([], 24, now)).toEqual({
        total: 0,
        series: [],
        environments: [],
    });
});
