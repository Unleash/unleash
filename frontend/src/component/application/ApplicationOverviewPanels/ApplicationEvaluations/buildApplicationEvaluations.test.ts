import { expect, test } from 'vitest';
import { buildApplicationEvaluations } from './buildApplicationEvaluations.ts';

test('sums the evaluations in total and per environment', () => {
    const result = buildApplicationEvaluations([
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
    ]);

    expect(result.total).toBe(35);
    expect(result.environments).toEqual([
        { name: 'production', count: 30 },
        { name: 'development', count: 5 },
    ]);
});

test('has nothing to show without evaluations', () => {
    expect(buildApplicationEvaluations([])).toEqual({
        total: 0,
        environments: [],
    });
});
