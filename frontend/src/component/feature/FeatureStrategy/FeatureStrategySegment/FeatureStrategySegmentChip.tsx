import type { Ref } from 'react';
import type { ISegment } from 'interfaces/segment';
import { Tooltip } from '@mui/material';
import { FeatureStrategyChip } from 'component/feature/FeatureStrategy/FeatureStrategyChip/FeatureStrategyChip';
import { FeatureStrategySegmentTooltipContent } from 'component/feature/FeatureStrategy/FeatureStrategySegment/FeatureStrategySegmentTooltipContent';

interface IFeatureStrategySegmentChipProps {
    segment: ISegment;
    onRemove: () => void;
    ref?: Ref<HTMLDivElement>;
}

export const FeatureStrategySegmentChip = ({
    segment,
    onRemove,
    ref,
}: IFeatureStrategySegmentChipProps) => (
    <FeatureStrategyChip
        ref={ref}
        label={
            <Tooltip
                title={
                    <FeatureStrategySegmentTooltipContent segment={segment} />
                }
                arrow
                slotProps={{
                    tooltip: {
                        sx: (theme) => ({
                            bgcolor: theme.palette.neutral.dark,
                            borderRadius: `${theme.shape.borderRadius}px`,
                            padding: theme.spacing(1, 1.25),
                        }),
                    },
                    arrow: {
                        sx: (theme) => ({
                            color: theme.palette.neutral.dark,
                        }),
                    },
                }}
            >
                <span>{segment.name}</span>
            </Tooltip>
        }
        onDelete={onRemove}
    />
);
