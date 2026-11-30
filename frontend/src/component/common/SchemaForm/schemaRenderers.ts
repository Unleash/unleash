import type { JsonSchemaProperty } from 'interfaces/jsonSchema';
import {
    isArraySchema,
    isBooleanSchema,
    isDateTimeSchema,
    isDictionarySchema,
    isEnumSchema,
    isObjectWithPropertiesSchema,
    isPlainStringOrNumberSchema,
    rootJsonTypeOf,
    type SchemaMatcher,
    withoutNull,
} from './schemaMatchers.ts';

const unresolvedKeywords = [
    '$ref',
    'oneOf',
    'anyOf',
    'allOf',
    'not',
    'if',
    'then',
    'else',
    'prefixItems',
    'patternProperties',
];

const schemaRenderers = [
    { name: 'group', matches: isObjectWithPropertiesSchema },
    { name: 'array', matches: isArraySchema },
    { name: 'dictionary', matches: isDictionarySchema },
    { name: 'boolean', matches: isBooleanSchema },
    { name: 'dateTime', matches: isDateTimeSchema },
    { name: 'enum', matches: isEnumSchema },
    { name: 'text', matches: isPlainStringOrNumberSchema },
] as const satisfies readonly { name: string; matches: SchemaMatcher }[];

export type SchemaRendererName = (typeof schemaRenderers)[number]['name'];

export const schemaRendererName = (
    declaredSchema: JsonSchemaProperty,
): SchemaRendererName | undefined => {
    const { schema } = withoutNull(declaredSchema);
    if (unresolvedKeywords.some((keyword) => keyword in schema)) {
        return undefined;
    }
    return schemaRenderers.find(({ matches }) => matches(schema))?.name;
};

export type RootRendererName = Extract<
    SchemaRendererName,
    'group' | 'array' | 'dictionary'
>;

export const rootRendererName = (
    schema: JsonSchemaProperty,
): RootRendererName => {
    if (rootJsonTypeOf(schema) === 'array') return 'array';
    if (schemaRendererName(schema) === 'dictionary') return 'dictionary';
    return 'group';
};
