import { createUuid } from 'utils/createUuid';
import { VariantForm, variantNameInputId } from './VariantForm/VariantForm.tsx';
import type React from 'react';
import {
    type ReactNode,
    type SetStateAction,
    useCallback,
    useEffect,
    useMemo,
    useReducer,
    useRef,
    useState,
} from 'react';
import type { StrategyVariantEdit } from './strategyVariantEdit.ts';
import { WeightType } from '../../../constants/variantTypes.ts';
import { styled, useTheme, Button, Divider, Tabs } from '@mui/material';
import type { StrategyFormState } from 'interfaces/strategy';
import type {
    FailedVariantsSubmit,
    PayloadSchemaMismatch,
} from '../FeatureStrategy/FeatureStrategyForm/useStrategyFormValidation.ts';
import {
    useFocusTarget,
    variantsFocusKey,
} from '../FeatureStrategy/FeatureStrategyForm/formFocus.tsx';
import type { JsonSchemaProperty } from 'interfaces/jsonSchema';
import { useEventTracker } from 'hooks/useEventTracker';
import Add from '@mui/icons-material/Add';
import { VariantPill } from './VariantPill/VariantPill.tsx';
import { VariantsWeightBar } from './VariantsWeightBar/VariantsWeightBar.tsx';
import {
    isValidVariant,
    weightsAddUpTo100,
} from './strategyVariantsValidation.ts';
import { compareVariantNames } from '@server/util/compareVariantNames.js';
import { distributeVariantWeights } from '@server/util/distributeVariantWeights.js';
import { stripes } from './fixedWeightStripes.ts';

const EmptyStateDescription = styled('p')(({ theme }) => ({
    marginBottom: theme.spacing(2),
    color: theme.palette.text.secondary,
}));

const PillRow = styled('div')(({ theme }) => ({
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.spacing(1),
    marginBottom: theme.spacing(2),
}));

const VariantFormArea = styled('div')(({ theme }) => ({
    minHeight: theme.spacing(36),
}));

const FixedWeightsHint = styled('div')(({ theme }) => ({
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: theme.spacing(0.5),
    fontSize: theme.typography.caption.fontSize,
    color: theme.palette.text.secondary,
}));

const HintText = styled('p')(({ theme }) => ({
    margin: theme.spacing(0, 1, 0, 0),
}));

const HintDivider = styled(Divider)(({ theme }) => ({
    height: theme.spacing(1.5),
}));

const ResetWeightsButton = styled(Button)(({ theme }) => ({
    padding: theme.spacing(0, 1),
    minWidth: 'auto',
    '&[aria-disabled="true"]': {
        color: theme.palette.action.disabled,
        cursor: 'default',
        '&:hover': {
            backgroundColor: 'transparent',
        },
    },
}));

const StripesIcon = styled('span')(({ theme }) => ({
    width: theme.spacing(2),
    height: theme.spacing(1.25),
    marginRight: theme.spacing(1),
    borderRadius: theme.shape.borderRadiusSmall,
    background: stripes({
        stripeColor: theme.palette.text.disabled,
        gapColor: theme.palette.divider,
        stripeWidthPx: 2,
    }),
}));

const fixedWeightsSummary = (count: number) =>
    count === 1
        ? '1 weight is set manually'
        : `${count} weights are set manually`;

type FocusRequest =
    | { target: 'pill' }
    | { target: 'nameInput'; variantId: string };

interface StrategyVariantsProps<T extends StrategyFormState> {
    setStrategy: React.Dispatch<React.SetStateAction<T>>;
    strategy: T;
    failedVariantsSubmit?: FailedVariantsSubmit;
    payloadSchemaMismatch?: PayloadSchemaMismatch;
    clearFailedVariantsSubmit?: () => void;
    canRenamePreexistingVariants?: boolean;
    payloadSchema?: JsonSchemaProperty;
    variantsNotice?: ReactNode;
}

const indicesToFixAroundHandle = (
    variants: StrategyVariantEdit[],
    draggedHandleIndex: number,
): number[] => {
    const leftIndex = draggedHandleIndex;
    const rightIndex = draggedHandleIndex + 1;
    const isVariable = (index: number) =>
        variants[index].weightType === WeightType.VARIABLE;

    const variableVariantsOutsidePair = variants.some(
        (_, index) =>
            isVariable(index) && index !== leftIndex && index !== rightIndex,
    );
    if (variableVariantsOutsidePair) {
        return [leftIndex, rightIndex];
    }
    if (isVariable(rightIndex)) {
        return [leftIndex];
    }
    return [];
};

const focusMovesInto = (event: React.FocusEvent, container: Element | null) =>
    event.relatedTarget instanceof Node &&
    Boolean(container?.contains(event.relatedTarget));

export const StrategyVariants = <T extends StrategyFormState>({
    strategy,
    setStrategy,
    failedVariantsSubmit,
    payloadSchemaMismatch,
    clearFailedVariantsSubmit,
    canRenamePreexistingVariants,
    payloadSchema,
    variantsNotice,
}: StrategyVariantsProps<T>) => {
    const { trackEvent } = useEventTracker();
    const initialVariants = (strategy.variants || [])
        .toSorted(compareVariantNames)
        .map((variant, _, allVariants) => ({
            ...variant,
            new: canRenamePreexistingVariants || false,
            isValid: isValidVariant(variant, allVariants),
            id: createUuid(),
        }));
    const [variantsEdit, setVariantsEdit] = useReducer(
        (
            prev: StrategyVariantEdit[],
            update: SetStateAction<StrategyVariantEdit[]>,
        ) =>
            distributeVariantWeights(
                typeof update === 'function' ? update(prev) : update,
            ),
        initialVariants,
        distributeVariantWeights,
    );

    const sortVariants = () => {
        setVariantsEdit((prev) => prev.toSorted(compareVariantNames));
    };

    const barWrapperRef = useRef<HTMLDivElement>(null);

    const [selectedVariantId, setSelectedVariantId] = useState(
        initialVariants[0]?.id,
    );
    const pillListRef = useRef<HTMLDivElement>(null);
    const [focusRequest, setFocusRequest] = useState<FocusRequest>();

    useEffect(() => {
        if (!focusRequest) return;
        if (focusRequest.target === 'pill') {
            pillListRef.current
                ?.querySelector<HTMLElement>('[aria-selected="true"]')
                ?.focus();
            return;
        }
        document
            .getElementById(variantNameInputId(focusRequest.variantId))
            ?.focus();
    }, [focusRequest]);
    const theme = useTheme();

    const stickiness =
        strategy?.parameters && 'stickiness' in strategy?.parameters
            ? String(strategy.parameters.stickiness)
            : 'default';

    // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on stickiness and the serialized variants on purpose; variantsEdit is a new array on every edit and setStrategy is a stable setter
    useEffect(() => {
        setStrategy((prev: T) => ({
            ...prev,
            variants: variantsEdit.map((variant) => ({
                stickiness,
                name: variant.name,
                weight: variant.weight,
                payload: variant.payload,
                weightType: variant.weightType,
            })),
        }));
    }, [stickiness, JSON.stringify(variantsEdit)]);

    const updateVariant = (updatedVariant: StrategyVariantEdit, id: string) => {
        setVariantsEdit((prevVariants) =>
            prevVariants.map((prevVariant) =>
                prevVariant.id === id
                    ? { ...updatedVariant, weight: prevVariant.weight }
                    : prevVariant,
            ),
        );
    };

    const setVariantWeight = (weight: number, id: string) => {
        setVariantsEdit((prevVariants) => {
            return prevVariants.map((variant) => {
                if (variant.id !== id) return variant;
                return {
                    ...variant,
                    weight,
                    weightType: WeightType.FIX,
                };
            });
        });
    };

    const resetAllWeightsToAutomatic = () => {
        setVariantsEdit((prevVariants) =>
            prevVariants.map((variant) => ({
                ...variant,
                weightType: WeightType.VARIABLE,
            })),
        );
    };

    const addVariant = () => {
        const id = createUuid();
        setVariantsEdit((variantsEdit) => [
            ...variantsEdit,
            {
                name: '',
                weightType: WeightType.VARIABLE,
                weight: 0,
                stickiness,
                new: true,
                isValid: false,
                id,
            },
        ]);
        setSelectedVariantId(id);
        setFocusRequest({ target: 'nameInput', variantId: id });
        trackEvent('strategy-variants', {
            props: {
                eventType: 'variant added',
            },
        });
    };

    const changeWeights = useCallback(
        (weights: number[]) =>
            setVariantsEdit((prevVariants) =>
                prevVariants.map((variant, index) => ({
                    ...variant,
                    weight: weights[index],
                })),
            ),
        [],
    );

    const fixDraggedVariants = useCallback(
        (draggedHandleIndex: number) =>
            setVariantsEdit((prevVariants) => {
                const indicesToFix = indicesToFixAroundHandle(
                    prevVariants,
                    draggedHandleIndex,
                );
                return prevVariants.map((variant, index) =>
                    indicesToFix.includes(index)
                        ? { ...variant, weightType: WeightType.FIX }
                        : variant,
                );
            }),
        [],
    );

    const selectVariant = useCallback(
        (_: unknown, id: string) => setSelectedVariantId(id),
        [],
    );

    const removeVariant = (id: string) => {
        const removedIndex = variantsEdit.findIndex(
            (variant) => variant.id === id,
        );
        const remaining = variantsEdit.filter((variant) => variant.id !== id);
        setVariantsEdit(remaining);
        setSelectedVariantId(remaining[Math.max(removedIndex - 1, 0)]?.id);
        setFocusRequest({ target: 'pill' });
    };

    const variantColor = useCallback(
        (index: number) =>
            theme.palette.variants[index % theme.palette.variants.length],
        [theme],
    );

    const barVariants = useMemo(
        () =>
            variantsEdit.map((variant, index) => ({
                id: variant.id,
                name: variant.name,
                weight: variant.weight,
                color: variantColor(index),
                hasFixedWeight: variant.weightType === WeightType.FIX,
            })),
        [variantsEdit, variantColor],
    );

    const variantWeightsError = !weightsAddUpTo100(variantsEdit);

    const submitAttemptFailed = Boolean(failedVariantsSubmit);
    const variantHasError = (variant: StrategyVariantEdit) =>
        !variant.isValid || Boolean(payloadSchemaMismatch?.(variant));

    const [erroredFieldFocusRequest, setErroredFieldFocusRequest] =
        useState<Record<string, never>>();

    useFocusTarget(variantsFocusKey, {
        reveal: () => {
            const firstInvalid = variantsEdit.find(variantHasError);
            if (firstInvalid) {
                setSelectedVariantId(firstInvalid.id);
            }
        },
        focus: () => setErroredFieldFocusRequest({}),
    });

    const allVariantsAreValid =
        variantsEdit.length === 0 ||
        (!variantsEdit.some(variantHasError) && !variantWeightsError);
    useEffect(() => {
        if (submitAttemptFailed && allVariantsAreValid) {
            setErroredFieldFocusRequest(undefined);
            clearFailedVariantsSubmit?.();
        }
    }, [submitAttemptFailed, allVariantsAreValid, clearFailedVariantsSubmit]);

    if (variantsEdit.length === 0) {
        return (
            <>
                <EmptyStateDescription>
                    Everyone gets the same experience by default. Add one
                    variant to send a payload. Add multiple to run an
                    experiment.
                </EmptyStateDescription>
                <Button
                    onClick={addVariant}
                    startIcon={<Add />}
                    variant='outlined'
                    size='medium'
                    data-testid='ADD_STRATEGY_VARIANT_BUTTON'
                >
                    Add variant
                </Button>
            </>
        );
    }

    const selectedVariant =
        variantsEdit.find((variant) => variant.id === selectedVariantId) ??
        variantsEdit[0];
    const selectedIndex = variantsEdit.indexOf(selectedVariant);
    const fixedWeightVariants = variantsEdit.filter(
        (variant) => variant.weightType === WeightType.FIX,
    );
    const hasFixedWeights = fixedWeightVariants.length > 0;

    return (
        <>
            {variantsNotice}
            <div ref={barWrapperRef}>
                <VariantsWeightBar
                    variants={barVariants}
                    weightsError={variantWeightsError}
                    onWeightsChange={changeWeights}
                    onDragStart={fixDraggedVariants}
                    onHandleRelease={sortVariants}
                />
            </div>
            <PillRow>
                <Tabs
                    ref={pillListRef}
                    value={selectedVariant.id}
                    onChange={selectVariant}
                    selectionFollowsFocus
                    aria-label='Variants'
                    sx={{ minHeight: 0, overflow: 'visible' }}
                    slotProps={{
                        indicator: { sx: { display: 'none' } },
                        scroller: { style: { overflow: 'visible' } },
                        list: { sx: { flexWrap: 'wrap', gap: 1 } },
                    }}
                >
                    {variantsEdit.map((variant, index) => (
                        <VariantPill
                            key={variant.id}
                            value={variant.id}
                            name={variant.name}
                            weight={variant.weight}
                            color={variantColor(index)}
                            hasFixedWeight={
                                variant.weightType === WeightType.FIX
                            }
                            hasError={
                                submitAttemptFailed && variantHasError(variant)
                            }
                        />
                    ))}
                </Tabs>
                <Button
                    onClick={addVariant}
                    variant='text'
                    size='small'
                    startIcon={<Add />}
                    data-testid='ADD_STRATEGY_VARIANT_BUTTON'
                >
                    Add variant
                </Button>
            </PillRow>

            <VariantFormArea>
                <VariantForm
                    onNameBlur={(event: React.FocusEvent<HTMLInputElement>) => {
                        if (!focusMovesInto(event, barWrapperRef.current))
                            sortVariants();
                    }}
                    key={selectedVariant.id}
                    variant={selectedVariant}
                    variants={variantsEdit}
                    payloadSchema={payloadSchema}
                    changeWeight={(weight) =>
                        setVariantWeight(weight, selectedVariant.id)
                    }
                    updateVariant={(updatedVariant) =>
                        updateVariant(updatedVariant, selectedVariant.id)
                    }
                    removeVariant={() => removeVariant(selectedVariant.id)}
                    decorationColor={variantColor(selectedIndex)}
                    weightsError={variantWeightsError}
                    failedVariantsSubmit={failedVariantsSubmit}
                    payloadSchemaMismatch={payloadSchemaMismatch?.(
                        selectedVariant,
                    )}
                    erroredFieldFocusRequest={erroredFieldFocusRequest}
                />
            </VariantFormArea>
            <FixedWeightsHint>
                {hasFixedWeights ? (
                    <>
                        <StripesIcon aria-hidden />
                        <HintText>
                            {fixedWeightsSummary(fixedWeightVariants.length)}
                        </HintText>
                        <HintDivider orientation='vertical' />
                    </>
                ) : null}
                <ResetWeightsButton
                    type='button'
                    variant='text'
                    size='small'
                    aria-disabled={!hasFixedWeights}
                    disableRipple={!hasFixedWeights}
                    onClick={
                        hasFixedWeights ? resetAllWeightsToAutomatic : undefined
                    }
                >
                    Reset all to automatic
                </ResetWeightsButton>
            </FixedWeightsHint>
        </>
    );
};
