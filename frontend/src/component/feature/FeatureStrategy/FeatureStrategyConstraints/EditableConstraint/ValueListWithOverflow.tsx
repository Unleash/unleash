import { Button, styled } from '@mui/material';
import { forwardRef, type PropsWithChildren, useState } from 'react';
import {
    ValueList,
    type ValueListHandle,
    type ValueListProps,
} from './ValueList.tsx';

const MAX_VISIBLE_VALUES = 10;

const ToggleButton = styled(Button)(({ theme }) => ({
    fontWeight: theme.typography.fontWeightMedium,
    padding: theme.spacing(0, 1),
    minWidth: 'auto',
    borderRadius: theme.shape.borderRadiusSmall,
}));

export const ValueListWithOverflow = forwardRef<
    ValueListHandle,
    PropsWithChildren<ValueListProps>
>(({ values = [], children, ...props }, ref) => {
    const [expanded, setExpanded] = useState(false);

    const visibleValues = values.slice(0, MAX_VISIBLE_VALUES);
    const overflowCount = values.length - visibleValues.length;
    const showAllValues = expanded && overflowCount > 0;

    if (showAllValues) {
        return (
            <>
                <ValueList ref={ref} values={values} {...props} />
                <ToggleButton
                    variant='text'
                    size='medium'
                    aria-expanded
                    onClick={() => setExpanded(false)}
                >
                    Show less
                </ToggleButton>
                {children}
            </>
        );
    }

    return (
        <>
            <ValueList ref={ref} values={visibleValues} {...props} />
            {overflowCount > 0 ? (
                <ToggleButton
                    variant='text'
                    size='medium'
                    aria-label={`Show ${overflowCount} more value${overflowCount === 1 ? '' : 's'}`}
                    aria-expanded={false}
                    onClick={() => setExpanded(true)}
                >
                    and {overflowCount} more
                </ToggleButton>
            ) : null}
            {children}
        </>
    );
});
