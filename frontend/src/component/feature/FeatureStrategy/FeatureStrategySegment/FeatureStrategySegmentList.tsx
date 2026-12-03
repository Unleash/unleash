import type React from 'react';
import type { ISegment } from 'interfaces/segment';
import { FeatureStrategySegmentChip } from 'component/feature/FeatureStrategy/FeatureStrategySegment/FeatureStrategySegmentChip';
import { Alert, styled } from '@mui/material';
import { useUiFlag } from 'hooks/useUiFlag';
import { useRemovableListFocus } from 'hooks/useRemovableListFocus';
import { SegmentOperatorSelect } from './SegmentOperatorSelect.tsx';

interface IFeatureStrategySegmentListProps {
    segments: ISegment[];
    setSegments: React.Dispatch<React.SetStateAction<ISegment[]>>;
    getEmptyListFocusTarget: () => HTMLElement | null;
}

const StyledList = styled('div')(({ theme }) => ({
    display: 'flex',
    flexWrap: 'wrap',
    gap: theme.spacing(1),
}));

export const FeatureStrategySegmentList = ({
    segments,
    setSegments,
    getEmptyListFocusTarget,
}: IFeatureStrategySegmentListProps) => {
    const canChooseOperator = useUiFlag('sdkProtocolV3');
    const { setItemRef, moveFocusAfterRemoval } =
        useRemovableListFocus<HTMLDivElement>(
            segments.length,
            getEmptyListFocusTarget,
        );

    if (segments.length === 0) {
        return null;
    }

    const removeSegment = (segment: ISegment, index: number) => {
        moveFocusAfterRemoval(index);
        setSegments((prev) => prev.filter((s) => s.id !== segment.id));
    };

    const emptySegments = segments.filter(
        (segment) => !segment.constraints || segment.constraints.length === 0,
    );

    return (
        <>
            {emptySegments.length ? (
                <Alert severity='warning'>
                    <strong>Heads up:</strong>{' '}
                    {emptySegments.map((s) => s.name).join(', ')}{' '}
                    {emptySegments.length > 1 ? 'have' : 'has'} no constraints,
                    so {emptySegments.length > 1 ? 'they' : 'it'} won't have any
                    effect. Without other constraints, everyone will get this
                    flag.
                </Alert>
            ) : null}
            {canChooseOperator && segments.length > 1 ? (
                <SegmentOperatorSelect />
            ) : null}
            <StyledList>
                {segments.map((segment, index) => (
                    <FeatureStrategySegmentChip
                        key={segment.id}
                        ref={setItemRef(index)}
                        segment={segment}
                        onRemove={() => removeSegment(segment, index)}
                    />
                ))}
            </StyledList>
        </>
    );
};
