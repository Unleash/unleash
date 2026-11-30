import type { JsonSchemaProperty } from 'interfaces/jsonSchema';
import {
    acceptsEmptyString,
    isArraySchema,
    isBooleanSchema,
    isDictionarySchema,
    isDateTimeSchema,
    isEnumSchema,
    isNumericSchema,
    isObjectWithPropertiesSchema,
    withoutNull,
} from 'component/common/SchemaForm/schemaMatchers.ts';
import { rootRendererName } from 'component/common/SchemaForm/schemaRenderers.ts';
import { isPlainObject } from 'utils/plainObject';
import { parseDateValue, parseValidDate } from 'component/common/util.ts';

const firstExample = (schema: JsonSchemaProperty): unknown => {
    const { examples } = schema;
    return Array.isArray(examples) && examples.length > 0
        ? examples[0]
        : undefined;
};

export const asRecord = (value: unknown): Record<string, unknown> =>
    isPlainObject(value) ? value : {};

const emptyValueForProperty = (declared: JsonSchemaProperty): unknown => {
    const { schema, emptyValue } = withoutNull(declared);
    if (emptyValue === null) return null;
    if (isArraySchema(schema)) return [];
    if (isBooleanSchema(schema)) return false;
    if (isDictionarySchema(schema)) return {};
    if (isEnumSchema(schema)) return schema.enum?.[0];
    if (isNumericSchema(schema)) return 0;
    return acceptsEmptyString(schema) ? '' : undefined;
};

type FallbackProperty = {
    propSchema: JsonSchemaProperty;
    key: string;
    rootExample: Record<string, unknown>;
    required: boolean;
};

const resolvedFormValue = (
    schema: JsonSchemaProperty,
    fallbackValue: (property: FallbackProperty) => unknown,
    ancestorRequired = true,
): Record<string, unknown> => {
    const rootDefault = asRecord(schema.default);
    const rootExample = asRecord(firstExample(schema));
    const requiredKeys = new Set(schema.required ?? []);

    return Object.fromEntries(
        Object.entries(schema.properties ?? {}).map(([key, propSchema]) => {
            const required = ancestorRequired && requiredKeys.has(key);

            if (isObjectWithPropertiesSchema(propSchema)) {
                const effectiveDefault = isPlainObject(propSchema.default)
                    ? propSchema.default
                    : rootDefault[key];
                const effectiveExamples =
                    firstExample(propSchema) !== undefined
                        ? propSchema.examples
                        : rootExample[key] !== undefined
                          ? [rootExample[key]]
                          : undefined;

                const nestedValue = resolvedFormValue(
                    {
                        ...propSchema,
                        default: effectiveDefault,
                        examples: effectiveExamples,
                    },
                    fallbackValue,
                    required,
                );

                const hasDefault = Object.values(nestedValue).some(
                    (value) => value !== undefined,
                );
                return [key, hasDefault || required ? nestedValue : undefined];
            }

            return [
                key,
                propSchema.default ??
                    rootDefault[key] ??
                    fallbackValue({ propSchema, key, rootExample, required }),
            ];
        }),
    );
};

const firstArray = (...candidates: unknown[]): unknown[] =>
    candidates.find(Array.isArray) ?? [];

const firstRecord = (...candidates: unknown[]): Record<string, unknown> =>
    candidates.find(isPlainObject) ?? {};

export const formValueWithExamplesAsDefaults = (
    schema: JsonSchemaProperty,
): unknown => {
    switch (rootRendererName(schema)) {
        case 'array':
            return firstArray(schema.default, firstExample(schema));
        case 'dictionary':
            return firstRecord(schema.default, firstExample(schema));
        case 'group':
            return resolvedFormValue(
                schema,
                ({ propSchema, key, rootExample }) =>
                    firstExample(propSchema) ?? rootExample[key],
            );
    }
};

export const defaultPayloadValue = (schema: JsonSchemaProperty): unknown => {
    switch (rootRendererName(schema)) {
        case 'array':
            return firstArray(schema.default);
        case 'dictionary':
            return firstRecord(schema.default);
        case 'group':
            return resolvedFormValue(schema, ({ propSchema, required }) =>
                required ? emptyValueForProperty(propSchema) : undefined,
            );
        case undefined:
            return undefined;
    }
};

export const toDateTimeInputValue = (value: unknown): string =>
    typeof value === 'string' && parseValidDate(value)
        ? parseDateValue(value)
        : '';

export const enumNoneValue = (
    declaredSchema: JsonSchemaProperty,
): '' | null | undefined => {
    const { schema, emptyValue } = withoutNull(declaredSchema);
    return schema.enum?.includes('') ? '' : emptyValue;
};

export const valueFromInput = (
    declaredSchema: JsonSchemaProperty,
    input: string,
): unknown => {
    const { schema, emptyValue } = withoutNull(declaredSchema);
    if (isEnumSchema(schema)) {
        return input
            ? schema.enum?.find((option) => String(option) === input)
            : enumNoneValue(declaredSchema);
    }
    if (!input) return acceptsEmptyString(schema) ? '' : emptyValue;
    if (isDateTimeSchema(schema)) {
        return parseValidDate(input)?.toISOString() ?? input;
    }
    if (isNumericSchema(schema)) return Number(input);
    return input;
};
