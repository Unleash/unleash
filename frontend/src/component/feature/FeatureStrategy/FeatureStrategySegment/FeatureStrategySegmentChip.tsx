import { type Ref, useId } from 'react';
import type { ISegment } from 'interfaces/segment';
import { FeatureStrategyChip } from 'component/feature/FeatureStrategy/FeatureStrategyChip/FeatureStrategyChip';
import { FeatureStrategySegmentTooltipContent } from 'component/feature/FeatureStrategy/FeatureStrategySegment/FeatureStrategySegmentTooltipContent';
import { HtmlTooltip } from 'component/common/HtmlTooltip/HtmlTooltip';

interface IFeatureStrategySegmentChipProps {
    segment: ISegment;
    onRemove: () => void;
    ref?: Ref<HTMLDivElement>;
}

export const FeatureStrategySegmentChip = ({
    segment,
    onRemove,
    ref,
}: IFeatureStrategySegmentChipProps) => {
    const hasNoConstraints =
        !segment.constraints || segment.constraints.length === 0;
    const noConstraintsWarningId = useId();

    const warningDescription = hasNoConstraints
        ? { 'aria-describedby': noConstraintsWarningId }
        : {};

    return (
        <HtmlTooltip
            title={<FeatureStrategySegmentTooltipContent segment={segment} />}
            arrow
            describeChild
        >
            <FeatureStrategyChip
                ref={ref}
                hasWarning={hasNoConstraints}
                {...warningDescription}
                label={
                    <>
                        {segment.name}
                        {hasNoConstraints ? (
                            <span id={noConstraintsWarningId} hidden>
                                This segment has no constraints, so it won't
                                have any effect.
                            </span>
                        ) : null}
                    </>
                }
                onDelete={onRemove}
            />
        </HtmlTooltip>
    );
};
