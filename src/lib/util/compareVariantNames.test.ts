import { describe, expect, test } from 'vitest';
import { compareVariantNames } from './compareVariantNames.js';
import { WeightType } from '../types/weight-type.js';

const variant = (name: string, weight?: number) => ({
    name,
    weight: weight ?? 0,
    weightType: weight === undefined ? WeightType.VARIABLE : WeightType.FIX,
    stickiness: 'default',
});

describe('compareVariantNames', () => {
    test('sorts variants alphabetically, empty variants at the end', () => {
        const input = [variant(''), variant('b'), variant(''), variant('a')];
        expect(input.toSorted(compareVariantNames)).toEqual([
            variant('a'),
            variant('b'),
            variant(''),
            variant(''),
        ]);
    });

    test('empty variants keep their relative order', () => {
        const input = [
            variant('', 1),
            variant('b'),
            variant('', 2),
            variant('', 3),
            variant('a'),
        ];
        expect(input.toSorted(compareVariantNames)).toEqual([
            variant('a'),
            variant('b'),
            variant('', 1),
            variant('', 2),
            variant('', 3),
        ]);
    });
});
