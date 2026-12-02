import { memo } from 'react';
import { styled, Tab, type TabProps } from '@mui/material';
import { Truncator } from 'component/common/Truncator/Truncator';
import { calculateVariantWeight } from 'component/common/util.ts';
import { ScreenReaderOnly } from 'component/common/ScreenReaderOnly/ScreenReaderOnly';
import { fixedWeightDotStripes } from '../fixedWeightStripes.ts';

const Pill = styled(Tab)(({ theme }) => ({
    minHeight: 0,
    minWidth: 0,
    padding: theme.spacing(0.75, 1.5),
    [theme.breakpoints.down('md')]: {
        padding: theme.spacing(0.75, 1.5),
    },
    background: theme.palette.background.paper,
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: theme.shape.borderRadiusExtraLarge,
    fontWeight: theme.typography.fontWeightRegular,
    '&:hover': {
        backgroundColor: theme.palette.background.paper,
    },
    '&.Mui-selected': {
        fontWeight: theme.typography.fontWeightRegular,
        borderColor: theme.palette.primary.main,
        boxShadow: `inset 0 0 0 1px ${theme.palette.primary.main}`,
    },
    '& > span': {
        color: 'inherit',
    },
    '&[data-error]': {
        borderColor: theme.palette.error.main,
    },
    '&[data-error].Mui-selected': {
        borderColor: theme.palette.error.main,
        boxShadow: `inset 0 0 0 1px ${theme.palette.error.main}`,
    },
}));

const Dot = styled('span')(({ theme }) => ({
    width: theme.spacing(1.5),
    height: theme.spacing(1.5),
    borderRadius: '50%',
}));

const Label = styled('span')(({ theme }) => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: theme.spacing(1),
}));

const NoName = styled('span')(({ theme }) => ({
    color: theme.palette.text.secondary,
    fontStyle: 'italic',
    lineHeight: 'normal',
}));

type VariantPillProps = Omit<TabProps, 'label' | 'icon'> & {
    name: string;
    weight: number;
    color: string;
    hasFixedWeight: boolean;
    hasError?: boolean;
};

export const VariantPill = memo(function VariantPill({
    name,
    weight,
    color,
    hasFixedWeight,
    hasError,
    ...tabProps
}: VariantPillProps) {
    const dotBackground = hasFixedWeight ? fixedWeightDotStripes(color) : color;

    return (
        <Pill
            {...tabProps}
            data-error={hasError || undefined}
            icon={<Dot aria-hidden style={{ background: dotBackground }} />}
            iconPosition='start'
            label={
                <Label>
                    {name ? (
                        <Truncator
                            component='span'
                            sx={(theme) => ({
                                maxWidth: theme.spacing(20),
                                lineHeight: 'normal',
                            })}
                        >
                            {name}
                        </Truncator>
                    ) : (
                        <NoName>No name</NoName>
                    )}
                    <ScreenReaderOnly as='span'>
                        {calculateVariantWeight(weight)}%
                    </ScreenReaderOnly>
                </Label>
            }
        />
    );
});
