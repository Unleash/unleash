import { useEffect, useRef, useState } from 'react';
import type {
    PayloadSchemaValidationSchema,
    PayloadSchemaValidationSchemaOneOfFiveNonMatchingPayloadsItem,
    PayloadSchemaValidationSchemaOneOfFiveNonMatchingPayloadsItemSourceKind,
} from 'openapi';
import { useDebouncedCallback } from 'hooks/useDebouncedCallback';
import { isPlainObject } from 'utils/plainObject';

type NonMatchingPayload =
    PayloadSchemaValidationSchemaOneOfFiveNonMatchingPayloadsItem;

const sourceLabels: Record<
    PayloadSchemaValidationSchemaOneOfFiveNonMatchingPayloadsItemSourceKind,
    string
> = {
    strategy: 'a strategy',
    changeRequest: 'a change request',
    releasePlan: 'a release plan',
};

const describeNonMatchingPayloads = ([
    first,
    ...rest
]: NonMatchingPayload[]): string => {
    const firstMismatch = `The payload of variant "${first.variantName}" in ${sourceLabels[first.source.kind]} does not match this schema: ${first.error}`;
    return rest.length
        ? `${firstMismatch} (and ${rest.length} more stored payload${rest.length === 1 ? '' : 's'})`
        : firstMismatch;
};

const describeValidation = (
    validation: PayloadSchemaValidationSchema,
): string | undefined => {
    switch (validation.status) {
        case 'valid':
            return undefined;
        case 'invalidSchema':
            return validation.error;
        case 'nonMatchingPayloads':
            return describeNonMatchingPayloads(validation.nonMatchingPayloads);
    }
};

export const usePayloadSchemaValidation = (
    schema: unknown,
    validate: (
        schema: Record<string, unknown>,
    ) => Promise<PayloadSchemaValidationSchema>,
    delayMs: number,
): string | undefined => {
    const [error, setError] = useState<string>();
    const latestSchema = useRef(schema);

    const check = useDebouncedCallback(
        async (checked: Record<string, unknown>) => {
            let validation: PayloadSchemaValidationSchema;
            try {
                validation = await validate(checked);
            } catch {
                return;
            }
            if (latestSchema.current === checked) {
                setError(describeValidation(validation));
            }
        },
        delayMs,
    );

    useEffect(() => {
        latestSchema.current = schema;
        setError(undefined);
        if (isPlainObject(schema)) {
            check(schema);
        } else {
            check.clear();
        }
    }, [schema, check]);

    return error;
};
