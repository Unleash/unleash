import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import type { IStrategy, StrategyFormState } from 'interfaces/strategy';
import type { IFormErrors } from 'hooks/useFormErrors';
import type { IPayload } from 'interfaces/featureToggle';
import type { ParametersSchema } from 'openapi/index.ts';
import { useUiFlag } from 'hooks/useUiFlag';
import useFeatureApi from 'hooks/api/actions/useFeatureApi/useFeatureApi';
import {
    type PayloadSchemaTarget,
    usePayloadSchemaApi,
} from 'hooks/api/actions/usePayloadSchemaApi/usePayloadSchemaApi';
import useToast from 'hooks/useToast';
import { useDebouncedCallback } from 'hooks/useDebouncedCallback';
import { formatUnknownError } from 'utils/formatUnknownError';
import {
    useConstraintsValidation,
    validateConstraints,
} from 'hooks/api/getters/useConstraintsValidation/useConstraintsValidation';
import { validateParameterValue } from 'utils/validateParameterValue';
import {
    hasJsonPayload,
    strategyVariantsAreValid,
} from 'component/feature/StrategyTypes/strategyVariantsValidation';
import {
    parameterFocusKey,
    useFormFocus,
    variantsFocusKey,
} from './formFocus.tsx';

export type FailedVariantsSubmit = Record<string, never>;

type PayloadSchemaCheck = {
    name: string;
    payload: IPayload & { type: 'json' };
} & ({ matches: true } | { matches: false; error: string });

type VariantWithPayload = { name: string; payload?: IPayload };

export type PayloadSchemaMismatch = (
    variant: VariantWithPayload,
) => string | undefined;

const payloadValidationDelayMs = 500;

export type StrategyFormType =
    | 'featureEnvironmentStrategy'
    | 'projectDefaultStrategy'
    | 'releaseTemplateStrategy';

type UseStrategyFormValidationParams = {
    strategy: StrategyFormState;
    strategyDefinition?: IStrategy;
    errors: IFormErrors;
    strategyFormType?: StrategyFormType;
    payloadSchemaTarget?: PayloadSchemaTarget;
};

export const useStrategyFormValidation = ({
    strategy,
    strategyDefinition,
    errors,
    strategyFormType = 'featureEnvironmentStrategy',
    payloadSchemaTarget,
}: UseStrategyFormValidationParams) => {
    const singlePageStrategyForm = useUiFlag('singlePageStrategyForm');
    const payloadSchemasEnabled = useUiFlag('payloadSchemas');
    const payloadSchemaApi = usePayloadSchemaApi(payloadSchemaTarget);
    const [validatingOnServer, setValidatingOnServer] = useState(false);
    const { validateConstraint } = useFeatureApi();
    const { setToastApiError } = useToast();
    const legacyFormHasValidConstraints = useConstraintsValidation(
        singlePageStrategyForm ? [] : strategy.constraints,
    );
    const [failedVariantsSubmit, setFailedVariantsSubmit] =
        useState<FailedVariantsSubmit>();
    const { focusRegistry, focusFirst } = useFormFocus();

    const groupIdIsOptional =
        strategyDefinition?.name === 'flexibleRollout' &&
        strategyFormType !== 'featureEnvironmentStrategy';
    const fetchedParameters = strategyDefinition?.parameters ?? [];
    const parameterDefinitions = fetchedParameters.map((parameter) =>
        groupIdIsOptional && parameter.name === 'groupId'
            ? { ...parameter, required: false }
            : parameter,
    );

    const validateParameter = (
        name: string,
        value?: ParametersSchema[string],
    ): boolean => {
        const definition = parameterDefinitions.find(
            (parameter) => parameter.name === name,
        );
        if (!definition) return true;

        const parameterValueError = validateParameterValue(definition, value);
        if (parameterValueError) {
            errors.setFormError(name, parameterValueError);
            return false;
        }
        errors.removeFormError(name);
        return true;
    };

    const validateAllParameters = (): boolean => {
        const results = parameterDefinitions.map((parameter) =>
            validateParameter(
                parameter.name,
                strategy.parameters?.[parameter.name],
            ),
        );
        return results.every(Boolean);
    };

    const invalidParameterNames = (): string[] => {
        const invalidParameters = parameterDefinitions.filter((parameter) =>
            validateParameterValue(
                parameter,
                strategy.parameters?.[parameter.name],
            ),
        );
        return invalidParameters.map((parameter) => parameter.name);
    };

    const validateVariants = (): boolean => {
        const variantsAreValid =
            !singlePageStrategyForm ||
            strategyVariantsAreValid(strategy.variants ?? []);
        setFailedVariantsSubmit(variantsAreValid ? undefined : {});
        return variantsAreValid;
    };

    const [payloadSchemaChecks, setPayloadSchemaChecks] = useState<
        PayloadSchemaCheck[]
    >([]);

    const checkVariantPayloads = async (
        variants: StrategyFormState['variants'],
    ): Promise<PayloadSchemaCheck[]> => {
        if (!payloadSchemasEnabled || !payloadSchemaApi) return [];
        const jsonVariants = (variants ?? []).filter(hasJsonPayload);
        const nonMatching =
            jsonVariants.length > 0
                ? await payloadSchemaApi.validateVariantPayloads(
                      jsonVariants.map(({ name, payload }) => ({
                          variantName: name,
                          value: payload.value,
                      })),
                  )
                : [];
        return jsonVariants.map(({ name, payload }): PayloadSchemaCheck => {
            const mismatch = nonMatching.find(
                ({ variantName, value }) =>
                    variantName === name && value === payload.value,
            );
            return mismatch
                ? { name, payload, matches: false, error: mismatch.error }
                : { name, payload, matches: true };
        });
    };

    const validatePayloadsWhileEditing = useDebouncedCallback(
        async (variants: StrategyFormState['variants']) => {
            try {
                setPayloadSchemaChecks(await checkVariantPayloads(variants));
            } catch {
                // advisory only: saving checks again and reports failures
            }
        },
        payloadValidationDelayMs,
    );

    useEffect(() => {
        validatePayloadsWhileEditing(strategy.variants);
    }, [strategy.variants, validatePayloadsWhileEditing]);

    const payloadSchemaMismatch = (variant: VariantWithPayload) => {
        const check = payloadSchemaChecks.find(
            ({ name, payload }) =>
                name === variant.name &&
                payload.type === variant.payload?.type &&
                payload.value === variant.payload.value,
        );
        return check?.matches === false ? check.error : undefined;
    };

    const serverChecksPass = async (): Promise<boolean> => {
        if (!singlePageStrategyForm) return true;

        setValidatingOnServer(true);
        try {
            await validateConstraints(
                strategy.constraints ?? [],
                validateConstraint,
            );
            const payloadChecks = await checkVariantPayloads(strategy.variants);
            const payloadsMatch = payloadChecks.every((check) => check.matches);
            flushSync(() => {
                setPayloadSchemaChecks(payloadChecks);
                if (!payloadsMatch) setFailedVariantsSubmit({});
            });
            if (!payloadsMatch) focusFirst([variantsFocusKey]);
            return payloadsMatch;
        } catch (error) {
            setToastApiError(formatUnknownError(error));
            return false;
        } finally {
            setValidatingOnServer(false);
        }
    };

    const formIsValid = async (): Promise<boolean> => {
        const parametersAreValid = validateAllParameters();
        const variantsAreValid = validateVariants();
        const localChecksPass =
            legacyFormHasValidConstraints &&
            parametersAreValid &&
            variantsAreValid;
        if (!localChecksPass) {
            focusFirst([
                ...invalidParameterNames().map(parameterFocusKey),
                ...(variantsAreValid ? [] : [variantsFocusKey]),
            ]);
            return false;
        }

        return serverChecksPass();
    };

    const clearFailedVariantsSubmit = () => setFailedVariantsSubmit(undefined);

    const legacyFormHasBlockingErrors =
        !singlePageStrategyForm &&
        (!legacyFormHasValidConstraints || errors.hasFormErrors());

    return {
        focusRegistry,
        failedVariantsSubmit,
        payloadSchemaMismatch,
        clearFailedVariantsSubmit,
        validateParameter,
        formIsValid,
        validatingOnServer,
        legacyFormHasBlockingErrors,
    };
};
