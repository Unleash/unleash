import { chipClasses, styled } from '@mui/material';
import { forwardRef, useImperativeHandle } from 'react';
import { FeatureStrategyChip } from 'component/feature/FeatureStrategy/FeatureStrategyChip/FeatureStrategyChip';
import { HtmlTooltip } from 'component/common/HtmlTooltip/HtmlTooltip';
import { useRemovableListFocus } from 'hooks/useRemovableListFocus';

const ValueListWrapper = styled('div')({
    display: 'contents',
});

const StyledList = styled('ul')({
    listStyle: 'none',
    display: 'contents',
});

const EditableValueChip = styled(FeatureStrategyChip)(({ theme }) => ({
    cursor: 'text',
    [`&.${chipClasses.clickable}:hover`]: {
        background: theme.palette.primary.container,
        outlineColor: theme.palette.primary.light,
    },
}));

export type ValueListProps = {
    values?: string[];
    removeValue: (value: string) => void;
    // the element that should receive focus when all value chips are deleted
    getEmptyListFocusTarget: () => HTMLElement | null;
    getValueTitle?: (value: string) => string | undefined;
    getValueLabel?: (value: string) => string;
    // when set, values can be clicked to edit them in place
    onEditValue?: (value: string) => void;
};

export type ValueListHandle = {
    focusValue: (index: number) => void;
};

export const ValueList = forwardRef<ValueListHandle, ValueListProps>(
    (
        {
            values = [],
            removeValue,
            getEmptyListFocusTarget,
            getValueTitle,
            getValueLabel,
            onEditValue,
        },
        ref,
    ) => {
        const { setItemRef, focusItem, moveFocusAfterRemoval } =
            useRemovableListFocus<HTMLDivElement>(
                values.length,
                getEmptyListFocusTarget,
            );

        useImperativeHandle(ref, () => ({ focusValue: focusItem }));

        const Chip = onEditValue ? EditableValueChip : FeatureStrategyChip;

        return (
            <ValueListWrapper>
                <StyledList>
                    {values.map((value, index) => {
                        const chip = (
                            <Chip
                                ref={setItemRef(index)}
                                labelSx={{
                                    display: 'block',
                                    whiteSpace: 'normal',
                                    userSelect: 'text',
                                }}
                                label={getValueLabel?.(value) ?? value}
                                title={getValueTitle?.(value)}
                                onClick={
                                    onEditValue
                                        ? () => onEditValue(value)
                                        : undefined
                                }
                                onDelete={() => {
                                    moveFocusAfterRemoval(index);
                                    removeValue(value);
                                }}
                            />
                        );
                        return (
                            <li key={value}>
                                {onEditValue ? (
                                    <HtmlTooltip
                                        title='Click to edit'
                                        arrow
                                        describeChild
                                    >
                                        {chip}
                                    </HtmlTooltip>
                                ) : (
                                    chip
                                )}
                            </li>
                        );
                    })}
                </StyledList>
            </ValueListWrapper>
        );
    },
);
