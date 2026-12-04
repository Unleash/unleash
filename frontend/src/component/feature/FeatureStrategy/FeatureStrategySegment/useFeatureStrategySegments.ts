import type { ISegment } from 'interfaces/segment';
import type { StrategyFormState } from 'interfaces/strategy';
import type React from 'react';
import { useSegmentsMap } from 'hooks/api/getters/useSegments/useSegmentsMap.ts';

export const useFeatureStrategySegments = <T extends StrategyFormState>(
    strategy: T,
    setStrategy: React.Dispatch<React.SetStateAction<T>>,
): [ISegment[], React.Dispatch<React.SetStateAction<ISegment[]>>] => {
    const segmentsById = useSegmentsMap();

    const resolveSegments = (ids: number[] = []) =>
        ids
            .map((id) => segmentsById.get(id))
            .filter((segment): segment is ISegment => Boolean(segment));

    const setSegments = (value: React.SetStateAction<ISegment[]>) => {
        setStrategy((prev: T) => {
            const next =
                value instanceof Function
                    ? value(resolveSegments(prev.segments))
                    : value;
            return {
                ...prev,
                segments: next.map((segment) => segment.id),
            };
        });
    };

    return [resolveSegments(strategy.segments), setSegments];
};
