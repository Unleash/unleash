// shared between the back end and front end
import { WeightType } from '../types/weight-type.js';

export const distributeVariantWeights = <
    T extends { weight: number; weightType: string },
>(
    variants: T[],
): T[] => {
    let variableCount = 0;
    let fixedWeight = 0;
    for (const variant of variants) {
        if (variant.weightType === WeightType.VARIABLE) {
            variableCount += 1;
        } else {
            fixedWeight += variant.weight;
        }
    }

    const averageWeight = Math.floor((1000 - fixedWeight) / variableCount);
    const remainder = (1000 - fixedWeight) % variableCount;
    let remainingVariables = variableCount;

    // Give the remaining weight units to the alphabetically last variable variants.
    // Gotta put it somewhere, maybe as well put it somewhere stable so that
    // saving this a second time can't move it around unexpectedly.
    return variants.map((variant) => {
        if (variant.weightType === WeightType.FIX) {
            return { ...variant };
        }
        const weight =
            averageWeight + (remainingVariables <= remainder ? 1 : 0);
        remainingVariables -= 1;
        return { ...variant, weight };
    });
};
