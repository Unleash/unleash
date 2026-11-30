import { WeightType } from '../../../constants/variantTypes.ts';
import type { StrategyVariantEdit } from './strategyVariantEdit.ts';

export const TOTAL_WEIGHT = 1000;

export const SLIDER_STEP = 10; // one whole percent

export const FIXED_WEIGHT_EXPLANATION =
    "This weight was set manually, so it's not automatically redistributed.";

export const VARIABLE_WEIGHT_EXPLANATION =
    'This weight adjusts automatically when other weights change.';

export const splitPositionsFromWeights = (weights: number[]): number[] => {
    const positions: number[] = [];
    let runningTotal = 0;
    for (const weight of weights.slice(0, -1)) {
        runningTotal += weight;
        positions.push(runningTotal);
    }
    return positions;
};

export const weightsAfterHandleDrag = ({
    previousWeights,
    targetPosition,
    draggedHandleIndex,
}: {
    previousWeights: number[];
    targetPosition: number; // where the handle should land (e.g. 850 puts it 85% of the way across the bar)
    draggedHandleIndex: number;
}): number[] => {
    const previousPositions = splitPositionsFromWeights(previousWeights);
    if (targetPosition === previousPositions[draggedHandleIndex]) {
        return previousWeights;
    }

    const leftVariantIndex = draggedHandleIndex;
    const rightVariantIndex = draggedHandleIndex + 1;
    const pairTotal =
        previousWeights[leftVariantIndex] + previousWeights[rightVariantIndex];
    const pairStart =
        previousPositions[draggedHandleIndex] -
        previousWeights[leftVariantIndex];

    const exactLeftWeight = Math.min(
        Math.max(targetPosition - pairStart, 0),
        pairTotal,
    );
    const draggedToPairEnd = exactLeftWeight === pairTotal;
    const leftWeight = draggedToPairEnd
        ? pairTotal // rounding to whole percents strands the remainder of an uneven pair total in the right variant, making 0 unreachable
        : Math.min(
              Math.round(exactLeftWeight / SLIDER_STEP) * SLIDER_STEP,
              pairTotal,
          );

    const nextWeights = [...previousWeights];
    nextWeights[leftVariantIndex] = leftWeight;
    nextWeights[rightVariantIndex] = pairTotal - leftWeight;
    return nextWeights;
};

// copied from the server impl; will be shared soon; removes the sorting (handled outside this function for better UX)
export const distributeWeights = (
    variants: StrategyVariantEdit[],
): StrategyVariantEdit[] => {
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
