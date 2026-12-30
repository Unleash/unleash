import type { FromSchema } from 'json-schema-to-ts';

const application = {
    appName: { type: 'string', example: 'checkout' },
    sdkName: { type: 'string', example: 'unleash-node-sdk' },
    sdkVersion: { type: 'string', example: '6.1.0' },
    specVersion: {
        type: 'string',
        example: '5.2.0',
        description: 'The client specification version the SDK reported.',
    },
    edgeSpecVersion: {
        type: 'string',
        example: 'direct',
        description:
            'The spec version of the Edge in between, or `direct` if none.',
    },
    lastSeen: { type: 'string', format: 'date-time' },
} as const;

const applicationRequired = [
    'appName',
    'sdkName',
    'sdkVersion',
    'specVersion',
    'edgeSpecVersion',
    'lastSeen',
] as const;

const environmentCompatibility = {
    type: 'object',
    additionalProperties: false,
    required: ['environment', 'capabilities', 'affected', 'unknown'],
    properties: {
        environment: { type: 'string', example: 'production' },
        capabilities: {
            type: 'array',
            items: { type: 'string' },
            example: ['cidrOperator'],
            description: 'The capabilities the flag uses in this environment.',
        },
        affected: {
            type: 'array',
            description:
                'Applications whose spec version is below a capability the flag uses.',
            items: {
                type: 'object',
                additionalProperties: false,
                required: [...applicationRequired, 'missing'],
                properties: {
                    ...application,
                    missing: {
                        type: 'array',
                        items: { type: 'string' },
                        example: ['cidrOperator'],
                        description:
                            'The capabilities this application cannot evaluate.',
                    },
                },
            },
        },
        unknown: {
            type: 'array',
            description:
                'Applications that sent no usable spec version, so it is not known whether they can evaluate the flag.',
            items: {
                type: 'object',
                additionalProperties: false,
                required: [...applicationRequired],
                properties: application,
            },
        },
    },
} as const;

export const sdkCompatibilitySchema = {
    $id: '#/components/schemas/sdkCompatibilitySchema',
    type: 'object',
    additionalProperties: false,
    description:
        'For each environment of a flag, which client specification capabilities the flag uses there, and the applications seen in that environment and project that cannot evaluate them.',
    required: ['environments'],
    properties: {
        environments: {
            type: 'array',
            description: 'One entry for each environment of the flag.',
            items: environmentCompatibility,
        },
    },
    components: {},
} as const;

export type SdkCompatibilitySchema = FromSchema<typeof sdkCompatibilitySchema>;
