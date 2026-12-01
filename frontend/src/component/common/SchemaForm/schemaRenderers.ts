import type { JsonSchemaProperty } from 'interfaces/jsonSchema';
import {
    isArraySchema,
    isBooleanSchema,
    isDateTimeSchema,
    isDictionarySchema,
    isEnumSchema,
    isObjectWithPropertiesSchema,
    isPlainStringOrNumberSchema,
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
    {
        name: 'group',
        matches: isObjectWithPropertiesSchema,
        children: (schema) => Object.values(schema.properties ?? {}),
    },
    {
        name: 'array',
        matches: isArraySchema,
        children: (schema) => [schema.items as JsonSchemaProperty],
    },
    {
        name: 'dictionary',
        matches: isDictionarySchema,
        children: (schema) => [
            schema.additionalProperties as JsonSchemaProperty,
        ],
    },
    { name: 'boolean', matches: isBooleanSchema },
    { name: 'dateTime', matches: isDateTimeSchema },
    { name: 'enum', matches: isEnumSchema },
    {
        name: 'text',
        matches: isPlainStringOrNumberSchema,
    },
] as const satisfies readonly (Omit<SchemaRenderer, 'name'> & {
    name: string;
})[];

export type SchemaRendererName = (typeof schemaRenderers)[number]['name'];

interface SchemaRenderer {
    name: SchemaRendererName;
    matches: SchemaMatcher;
    children?: (schema: JsonSchemaProperty) => JsonSchemaProperty[];
}

const findSchemaRenderer = (
    declaredSchema: JsonSchemaProperty,
): SchemaRenderer | undefined => {
    if (typeof declaredSchema !== 'object' || declaredSchema === null) {
        return undefined;
    }
    const { schema } = withoutNull(declaredSchema);
    if (unresolvedKeywords.some((keyword) => keyword in schema)) {
        return undefined;
    }
    return schemaRenderers.find(({ matches }) => matches(schema));
};

export const schemaRendererName = (
    schema: JsonSchemaProperty,
): SchemaRendererName | undefined => findSchemaRenderer(schema)?.name;

const isFieldRenderable = (schema: JsonSchemaProperty): boolean => {
    const renderer = findSchemaRenderer(schema);
    return (
        renderer !== undefined &&
        (renderer.children?.(schema) ?? []).every(isFieldRenderable)
    );
};

const rootRendererNames = ['group', 'array', 'dictionary'] as const;

export type RootRendererName = (typeof rootRendererNames)[number];

export const rootRendererName = (
    schema: JsonSchemaProperty,
): RootRendererName | undefined => {
    const name = schemaRendererName(schema);
    return rootRendererNames.find((rootName) => rootName === name);
};

export const isSchemaRenderable = (schema: JsonSchemaProperty): boolean =>
    rootRendererName(schema) !== undefined && isFieldRenderable(schema);
