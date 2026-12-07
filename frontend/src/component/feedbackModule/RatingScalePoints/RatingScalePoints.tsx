import type { ComponentProps, ReactNode } from 'react';
import { styled } from '@mui/material';

const StyledPoints = styled('div')(({ theme }) => ({
    display: 'flex',
    gap: theme.spacing(0.5),
}));

const StyledPoint = styled('span')(({ theme }) => ({
    flex: 1,
    minWidth: 0,
    height: theme.spacing(5),
    display: 'grid',
    placeItems: 'center',
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: theme.shape.borderRadiusMedium,
    '&:has(input)': {
        cursor: 'pointer',
    },
    '&:has(input):hover': {
        borderColor: theme.palette.primary.main,
    },
    '&:has(input:checked)': {
        borderColor: theme.palette.primary.main,
        backgroundColor: theme.palette.primary.main,
        color: theme.palette.primary.contrastText,
    },
    '&:has(input:focus-visible)': {
        outline: `2px solid ${theme.palette.primary.main}`,
        outlineOffset: 2,
    },
}));

type RatingScalePointsProps = {
    scale: number;
    renderInput?: (point: number) => ReactNode;
} & ComponentProps<'div'>;

export const RatingScalePoints = ({
    scale,
    renderInput,
    ...props
}: RatingScalePointsProps) => (
    <StyledPoints {...props}>
        {Array.from({ length: scale }, (_, index) => {
            const point = index + 1;
            return (
                <StyledPoint key={point} as={renderInput ? 'label' : 'span'}>
                    {renderInput?.(point)}
                    {point}
                </StyledPoint>
            );
        })}
    </StyledPoints>
);
