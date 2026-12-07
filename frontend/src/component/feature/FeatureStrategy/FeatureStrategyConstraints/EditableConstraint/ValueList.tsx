import { chipClasses, styled } from '@mui/material';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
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

const ValueChip = styled(FeatureStrategyChip, {
    shouldForwardProp: (prop) => prop !== 'editable' && prop !== 'hasWarning',
})<{ editable?: boolean; hasWarning?: boolean }>(
    ({ theme, editable, hasWarning }) => ({
        ...(editable && {
            cursor: 'text',
            [`&.${chipClasses.clickable}:hover`]: {
                background: theme.palette.primary.container,
                outlineColor: theme.palette.primary.light,
            },
        }),
        ...(hasWarning && {
            outlineColor: theme.palette.warning.containerBorder,
            [`& .${chipClasses.icon}`]: {
                color: theme.palette.warning.main,
                marginLeft: theme.spacing(1),
                marginRight: theme.spacing(-0.5),
                fontSize: theme.typography.body1.fontSize,
            },
        }),
    }),
);

export type ValueListProps = {
    values?: string[];
    removeValue: (value: string) => void;
    // the element that should receive focus when all value chips are deleted
    getEmptyListFocusTarget: () => HTMLElement | null;
    getValueTitle?: (value: string) => string | undefined;
    getValueLabel?: (value: string) => string;
    getValueWarning?: (value: string) => string | undefined;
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
            getValueWarning,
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

        return (
            <ValueListWrapper>
                <StyledList>
                    {values.map((value, index) => {
                        const warning = getValueWarning?.(value);
                        const tooltip =
                            warning ??
                            (onEditValue ? 'Click to edit' : undefined);
                        const chip = (
                            <ValueChip
                                ref={setItemRef(index)}
                                editable={Boolean(onEditValue)}
                                hasWarning={Boolean(warning)}
                                labelSx={{
                                    display: 'block',
                                    whiteSpace: 'normal',
                                    userSelect: 'text',
                                }}
                                label={getValueLabel?.(value) ?? value}
                                title={getValueTitle?.(value)}
                                icon={
                                    warning ? <WarningAmberIcon /> : undefined
                                }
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
                                {tooltip ? (
                                    <HtmlTooltip
                                        title={tooltip}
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
