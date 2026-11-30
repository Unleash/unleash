import { expect, test } from 'vitest';
import type { JsonSchemaProperty } from 'interfaces/jsonSchema';
import {
    type SchemaRendererName,
    schemaRendererName,
} from './schemaRenderers.ts';

test.each<[string, SchemaRendererName, JsonSchemaProperty]>([
    [
        'an object with both properties and additional properties',
        'group',
        {
            type: 'object',
            properties: { name: { type: 'string' } },
            additionalProperties: { type: 'string' },
        },
    ],
    [
        'a date-time string enum',
        'enum',
        { type: 'string', format: 'date-time', enum: ['2026-01-01T00:00Z'] },
    ],
    ['a number', 'text', { type: 'number' }],
])('%s is rendered with the %s renderer', (_, rendererName, schema) => {
    expect(schemaRendererName(schema)).toBe(rendererName);
});

test.each<[string, JsonSchemaProperty]>([
    ['the null type alone', { type: 'null' }],
    ['a union of two non-null types', { type: ['string', 'number'] }],
    ['an object without properties of its own', { type: 'object' }],
    [
        'an object allowing any additional properties',
        { type: 'object', additionalProperties: true },
    ],
    ['an array without an item schema', { type: 'array' }],
])('%s has no renderer', (_, schema) => {
    expect(schemaRendererName(schema)).toBeUndefined();
});

test.each([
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
])('a schema declaring %s has no renderer, even when its type alone has one', (keyword) => {
    expect(
        schemaRendererName({
            type: 'object',
            properties: { name: { type: 'string' } },
            [keyword]: {},
        }),
    ).toBeUndefined();
});
