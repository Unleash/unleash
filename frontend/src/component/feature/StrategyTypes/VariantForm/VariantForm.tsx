import { useEffect, useRef, useState } from 'react';
import { defaultPayloadValue } from 'component/common/SchemaForm/schemaFormValues.ts';
import Input from 'component/common/Input/Input.tsx';
import SelectMenu from 'component/common/select.tsx';
import { Button, InputAdornment, styled, Tooltip } from '@mui/material';
import type { IPayload } from 'interfaces/featureToggle.ts';
import {
    isNameUnique,
    payloadHasValidSyntax,
} from '../strategyVariantsValidation.ts';
import { WeightType } from 'constants/variantTypes.ts';
import {
    FIXED_WEIGHT_EXPLANATION,
    TOTAL_WEIGHT,
    VARIABLE_WEIGHT_EXPLANATION,
} from '../variantWeights.ts';
import { calculateVariantWeight } from 'component/common/util.ts';
import { HelpIcon } from 'component/common/HelpIcon/HelpIcon.tsx';
import { ScreenReaderOnly } from 'component/common/ScreenReaderOnly/ScreenReaderOnly.tsx';
import type { StrategyVariantEdit } from '../strategyVariantEdit.ts';
import { fixedWeightDotStripes } from '../fixedWeightStripes.ts';
import type { FailedVariantsSubmit } from '../../FeatureStrategy/FeatureStrategyForm/useStrategyFormValidation.ts';
import Delete from '@mui/icons-material/Delete';
import type { JsonSchemaProperty } from 'interfaces/jsonSchema.ts';
import { useUiFlag } from 'hooks/useUiFlag.ts';
import useUiConfig from 'hooks/api/getters/useUiConfig/useUiConfig.ts';
import { PayloadValueField } from './PayloadValueField.tsx';

export const variantNameInputId = (variantId: string) =>
    `variant-name-input-${variantId}`;

const variantPayloadValueId = (variantId: string) =>
    `variant-payload-value-${variantId}`;

const StyledVariantForm = styled('div')(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(1.5),
    padding: theme.spacing(2.5),
    marginBottom: theme.spacing(1.5),
    background: theme.palette.neutral.container,
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: theme.shape.borderRadiusLarge,
}));

const TopRow = styled('div')(({ theme }) => ({
    display: 'grid',
    gridAutoFlow: 'column',
    gridTemplateColumns: 'minmax(0, 1fr)',
    gridAutoColumns: 'auto',
    gap: theme.spacing(2),
    alignItems: 'start',
    [theme.breakpoints.down('sm')]: {
        gridAutoFlow: 'row',
        gridTemplateColumns: '1fr',
    },
}));

const Dot = styled('span', {
    shouldForwardProp: (prop) => prop !== 'color',
})<{ color?: string }>(({ theme, color }) => ({
    width: theme.spacing(1.5),
    height: theme.spacing(1.5),
    borderRadius: '50%',
    background: color || 'transparent',
    marginRight: theme.spacing(1),
    verticalAlign: 'middle',
    display: 'inline-block',
}));

const Field = styled('div')({
    display: 'flex',
    flexDirection: 'column',
});

const FieldLabelRow = styled('div')(({ theme }) => ({
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(0.5),
    height: theme.spacing(2.5),
}));

const FieldLabel = styled('label')(({ theme }) => ({
    fontSize: theme.typography.body2.fontSize,
    fontWeight: theme.typography.fontWeightBold,
    color: theme.palette.text.primary,
}));

const WeightInput = styled(Input)(({ theme }) => ({
    width: theme.spacing(12),
    [theme.breakpoints.down('sm')]: {
        width: '100%',
    },
}));

const PayloadTypeSelect = styled(SelectMenu)(({ theme }) => ({
    minWidth: theme.spacing(20),
}));

const RemoveButton = styled(Button)(({ theme }) => ({
    alignSelf: 'flex-start',
    marginLeft: theme.spacing(-0.5),
    color: theme.palette.text.secondary,
    fontWeight: theme.typography.fontWeightRegular,
    '&:hover': {
        backgroundColor: 'transparent',
        color: theme.palette.error.main,
    },
}));

const payloadOptions = [
    { key: 'string', label: 'string' },
    { key: 'json', label: 'JSON' },
    { key: 'csv', label: 'CSV' },
    { key: 'number', label: 'number' },
];

const emptyPayload = (
    isNew: boolean,
    schema?: JsonSchemaProperty,
): IPayload => {
    if (!isNew || !schema) {
        return { type: 'string', value: '' };
    }
    const defaultValue = defaultPayloadValue(schema);
    return {
        type: 'json',
        value:
            defaultValue === undefined
                ? ''
                : JSON.stringify(defaultValue, null, 2),
    };
};

enum ErrorField {
    NAME = 'name',
    INVALID_WEIGHT = 'invalidWeight',
    PAYLOAD = 'payload',
}

interface IVariantFormErrors {
    [ErrorField.NAME]?: string;
    [ErrorField.INVALID_WEIGHT]?: string;
    [ErrorField.PAYLOAD]?: string;
}

const takenNameMessage =
    'A variant with that name already exists for this environment.';

const invalidWeightMessage = 'Enter a valid number';

const jsonSyntaxError = (value: string): string => {
    try {
        JSON.parse(value);
    } catch (error) {
        if (error instanceof Error) return error.message;
    }
    return 'Invalid JSON';
};

const payloadError = (
    payload: IPayload,
    payloadSchemaMismatch?: string,
): string | undefined => {
    if (!payloadHasValidSyntax(payload)) {
        return payload.type === 'json'
            ? jsonSyntaxError(payload.value)
            : 'Invalid number';
    }
    if (payloadSchemaMismatch) {
        return `The payload does not match the flag's payload schema: ${payloadSchemaMismatch}`;
    }
};

const submitAttemptErrors = ({
    name,
    payload,
    otherVariants,
    canRenameVariant,
    payloadSchemaMismatch,
}: {
    name: string;
    payload: IPayload;
    otherVariants: { name: string }[];
    canRenameVariant: boolean;
    payloadSchemaMismatch?: string;
}): IVariantFormErrors => ({
    [ErrorField.NAME]: !name
        ? 'Variant name is required.'
        : canRenameVariant && !isNameUnique(name, otherVariants)
          ? takenNameMessage
          : undefined,
    [ErrorField.PAYLOAD]: payloadError(payload, payloadSchemaMismatch),
});

interface IVariantFormProps {
    variant: StrategyVariantEdit;
    variants: StrategyVariantEdit[];
    updateVariant: (updatedVariant: StrategyVariantEdit) => void;
    changeWeight: (weight: number) => void;
    removeVariant: (variantId: string) => void;
    decorationColor?: string;
    weightsError?: boolean;
    payloadSchema?: JsonSchemaProperty;
    payloadSchemaMismatch?: string;
    failedVariantsSubmit?: FailedVariantsSubmit;
    // a fresh object asks the form to focus its first errored field
    erroredFieldFocusRequest?: Record<string, never>;
    onNameBlur?: (event: React.FocusEvent<HTMLInputElement>) => void;
}

export const VariantForm = ({
    variant,
    variants,
    updateVariant,
    changeWeight,
    removeVariant,
    decorationColor,
    weightsError,
    payloadSchema,
    payloadSchemaMismatch,
    failedVariantsSubmit,
    erroredFieldFocusRequest,
    onNameBlur,
}: IVariantFormProps) => {
    const { isEnterprise } = useUiConfig();
    const payloadSchemasEnabled = useUiFlag('payloadSchemas') && isEnterprise();
    const schemaActive = payloadSchemasEnabled && Boolean(payloadSchema);

    const [name, setName] = useState(variant.name);
    const hasFixedWeight = variant.weightType === WeightType.FIX;
    const [percentage, setPercentage] = useState(
        String(calculateVariantWeight(variant.weight)),
    );
    const [payload, setPayload] = useState<IPayload>(
        variant.payload ||
            emptyPayload(variant.new, schemaActive ? payloadSchema : undefined),
    );

    const [errors, setErrors] = useState<IVariantFormErrors>({});

    const clearError = (field: ErrorField) => {
        setErrors((errors) => ({ ...errors, [field]: undefined }));
    };

    const setError = (field: ErrorField, error: string) => {
        setErrors((errors) => ({ ...errors, [field]: error }));
    };

    const canRenameVariant = Boolean(variant.new);
    const weightInputVisible =
        variants.filter(
            ({ id, weightType }) =>
                id !== variant.id && weightType === WeightType.VARIABLE,
        ).length > 0;

    const isProtectedVariant = (variant: StrategyVariantEdit): boolean => {
        const isVariable = variant.weightType === WeightType.VARIABLE;

        const atLeastOneFixedVariant = variants.some((variant) => {
            return variant.weightType === WeightType.FIX;
        });

        const hasOnlyOneVariableVariant =
            variants.filter((variant) => {
                return variant.weightType === WeightType.VARIABLE;
            }).length === 1;

        return (
            atLeastOneFixedVariant && hasOnlyOneVariableVariant && isVariable
        );
    };

    const otherVariants = variants.filter((other) => other.id !== variant.id);

    const onSetName = (name: string) => {
        clearError(ErrorField.NAME);
        if (canRenameVariant && !isNameUnique(name, otherVariants)) {
            setError(ErrorField.NAME, takenNameMessage);
        }
        setName(name.trim());
    };

    const fixedWeightOfOtherVariants = otherVariants
        .filter((other) => other.weightType === WeightType.FIX)
        .reduce((sum, other) => sum + other.weight, 0);
    const maxPercentage = (TOTAL_WEIGHT - fixedWeightOfOtherVariants) / 10;

    const onWeightChange = (input: HTMLInputElement) => {
        clearError(ErrorField.INVALID_WEIGHT);
        onSetPercentage(input.value);
    };

    const onWeightBlur = (input: HTMLInputElement) => {
        if (input.validity.badInput) {
            setError(ErrorField.INVALID_WEIGHT, invalidWeightMessage);
        }
    };

    const onSetPercentage = (typedPercentage: string) => {
        if (typedPercentage === '') {
            setPercentage('');
            return;
        }
        if (!isValidPercentage(typedPercentage)) {
            return;
        }
        const percentage =
            Number(typedPercentage) > maxPercentage
                ? String(maxPercentage)
                : typedPercentage;
        setPercentage(percentage);
        changeWeight(Math.round(Number(percentage) * 10));
    };

    const validatePayload = (payload: IPayload) => {
        const error = payloadError(payload, payloadSchemaMismatch);
        if (error) {
            setError(ErrorField.PAYLOAD, error);
        }
    };

    const isNameNotEmpty = (name: string) => Boolean(name.length);
    const isValidPercentage = (percentage: string) => {
        if (percentage === '') return false;
        if (percentage.match(/\.[0-9]{2,}$/)) return false;

        const percentageNumber = Number(percentage);
        return percentageNumber >= 0 && percentageNumber <= 100;
    };

    // biome-ignore lint/correctness/useExhaustiveDependencies: needs follow-up
    useEffect(() => {
        const newVariant: StrategyVariantEdit = {
            ...variant,
            name,
            weight: variant.weight,
            stickiness:
                variants?.length > 0 ? variants[0].stickiness : 'default',
            payload: payload.value ? payload : undefined,
            isValid:
                isNameNotEmpty(name) &&
                (!canRenameVariant || isNameUnique(name, otherVariants)) &&
                isValidPercentage(percentage) &&
                payloadHasValidSyntax(payload),
        };
        updateVariant(newVariant);
    }, [name, percentage, payload]);

    useEffect(() => {
        setPercentage(String(calculateVariantWeight(variant.weight)));
    }, [variant.weight]);

    const [autoFocusPayloadEditor, setAutoFocusPayloadEditor] = useState(false);

    const fieldsAtSubmitAttempt = useRef({
        name,
        payload,
        otherVariants,
        canRenameVariant,
        payloadSchemaMismatch,
    });
    fieldsAtSubmitAttempt.current = {
        name,
        payload,
        otherVariants,
        canRenameVariant,
        payloadSchemaMismatch,
    };

    useEffect(() => {
        if (!failedVariantsSubmit) {
            setAutoFocusPayloadEditor(false);
            return;
        }
        setErrors(submitAttemptErrors(fieldsAtSubmitAttempt.current));
    }, [failedVariantsSubmit]);

    useEffect(() => {
        if (!erroredFieldFocusRequest || !failedVariantsSubmit) return;
        const errors = submitAttemptErrors(fieldsAtSubmitAttempt.current);
        const fieldsInFormOrder = [
            { error: errors.name, inputId: variantNameInputId(variant.id) },
            {
                error: errors.payload,
                inputId: variantPayloadValueId(variant.id),
            },
        ];
        const firstErroredField = fieldsInFormOrder.find(
            (field) => field.error,
        );
        if (!firstErroredField) return;
        const target = document.getElementById(firstErroredField.inputId);
        if (target) {
            target.focus();
            return;
        }
        // CodeMirror renders later than the rest of the form, so we let
        // the editor focus itself once it's ready
        setAutoFocusPayloadEditor(true);
    }, [erroredFieldFocusRequest, failedVariantsSubmit, variant.id]);

    const weightError = weightsError
        ? 'Total weight may not exceed 100%'
        : errors.invalidWeight;

    const weightInputId = `variant-weight-input-${variant.id}`;
    const weightExplanationId = `${weightInputId}-explanation`;
    const dotBackground =
        decorationColor && hasFixedWeight
            ? fixedWeightDotStripes(decorationColor)
            : decorationColor;
    const weightExplanation = hasFixedWeight
        ? FIXED_WEIGHT_EXPLANATION
        : VARIABLE_WEIGHT_EXPLANATION;
    const valueInputId = variantPayloadValueId(variant.id);

    return (
        <StyledVariantForm data-testid='VARIANT'>
            <TopRow>
                <Input
                    id={variantNameInputId(variant.id)}
                    data-testid='VARIANT_NAME_INPUT'
                    label={
                        <>
                            <Dot color={dotBackground} aria-hidden />
                            Variant name
                        </>
                    }
                    fullWidth
                    onBlur={onNameBlur}
                    error={Boolean(errors.name)}
                    errorText={errors.name}
                    value={name}
                    onChange={(e) => onSetName(e.target.value)}
                    disabled={!canRenameVariant}
                    required
                />
                {weightInputVisible ? (
                    <Field>
                        <FieldLabelRow>
                            <FieldLabel htmlFor={weightInputId}>
                                Weight
                            </FieldLabel>
                            <HelpIcon tooltip={weightExplanation} />
                        </FieldLabelRow>
                        <WeightInput
                            id={weightInputId}
                            data-testid='VARIANT_WEIGHT_INPUT'
                            type='number'
                            label=''
                            error={Boolean(weightError)}
                            errorText={weightError}
                            value={percentage}
                            onChange={(e) => onWeightChange(e.target)}
                            onBlur={(e) => onWeightBlur(e.target)}
                            slotProps={{
                                input: {
                                    endAdornment: (
                                        <InputAdornment position='end'>
                                            %
                                        </InputAdornment>
                                    ),
                                },
                                htmlInput: {
                                    min: 0,
                                    max: maxPercentage,
                                    step: 'any', // auto-split weights have decimals; the browser's default step of 1 would reject them on submit
                                    'aria-describedby': weightExplanationId,
                                },
                            }}
                        />
                        <ScreenReaderOnly id={weightExplanationId}>
                            {weightExplanation}
                        </ScreenReaderOnly>
                    </Field>
                ) : null}
                <PayloadTypeSelect
                    id='variant-payload-type'
                    name='type'
                    label='Payload type'
                    value={payload.type}
                    options={payloadOptions}
                    onChange={(e) => {
                        clearError(ErrorField.PAYLOAD);
                        setPayload((payload) => ({
                            ...payload,
                            type: e.target.value as typeof payload.type,
                        }));
                    }}
                />
            </TopRow>
            <PayloadValueField
                value={payload}
                onChange={(next) => {
                    clearError(ErrorField.PAYLOAD);
                    setPayload(next);
                }}
                payloadSchema={schemaActive ? payloadSchema : undefined}
                id={valueInputId}
                autoFocusJsonEditor={autoFocusPayloadEditor}
                error={
                    payload.type === 'json'
                        ? payloadError(payload, payloadSchemaMismatch)
                        : errors.payload
                }
                onBlur={() => validatePayload(payload)}
            />
            <Tooltip
                arrow
                title={
                    isProtectedVariant(variant)
                        ? 'You need to have at least one variable variant'
                        : ''
                }
            >
                <span>
                    <RemoveButton
                        variant='text'
                        startIcon={<Delete />}
                        data-testid={`VARIANT_DELETE_BUTTON_${variant.name}`}
                        onClick={() => removeVariant(variant.id)}
                        disabled={isProtectedVariant(variant)}
                    >
                        Remove variant
                    </RemoveButton>
                </span>
            </Tooltip>
        </StyledVariantForm>
    );
};
