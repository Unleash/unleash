import { expect, test } from 'vitest';
import type { JsonSchemaProperty } from 'interfaces/jsonSchema';
import {
    isSchemaRenderable,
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
    [
        'a nullable array',
        'array',
        { type: ['array', 'null'], items: { type: 'string' } },
    ],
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
    ['a property without a type', { title: 'Mixed' }],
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

const supportedLeaf = { type: 'string' };
const unsupportedLeaf = { $ref: '#/$defs/name' };

test.each<[string, JsonSchemaProperty]>([
    [
        'an object',
        {
            type: 'object',
            properties: {
                address: {
                    type: 'object',
                    properties: { city: supportedLeaf },
                },
                tags: { type: 'array', items: supportedLeaf },
                labels: {
                    type: 'object',
                    additionalProperties: supportedLeaf,
                },
            },
        },
    ],
    [
        'a dictionary',
        {
            type: 'object',
            additionalProperties: {
                type: 'object',
                properties: { city: supportedLeaf },
            },
        },
    ],
    [
        'an array',
        {
            type: 'array',
            items: {
                type: 'object',
                properties: { city: supportedLeaf },
            },
        },
    ],
])('%s root whose fields all have renderers, however deeply nested, is renderable', (_, schema) => {
    expect(isSchemaRenderable(schema)).toBe(true);
});

test.each<[string, JsonSchemaProperty]>([
    [
        'a nested object property',
        {
            type: 'object',
            properties: {
                address: {
                    type: 'object',
                    properties: { city: unsupportedLeaf },
                },
            },
        },
    ],
    [
        'a dictionary value',
        {
            type: 'object',
            properties: {
                labels: {
                    type: 'object',
                    additionalProperties: unsupportedLeaf,
                },
            },
        },
    ],
    ['a root array item', { type: 'array', items: unsupportedLeaf }],
    [
        'a property given as a boolean schema',
        {
            type: 'object',
            properties: { name: true as unknown as JsonSchemaProperty },
        },
    ],
])('a schema is not renderable when %s has no renderer', (_, schema) => {
    expect(isSchemaRenderable(schema)).toBe(false);
});
