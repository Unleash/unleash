import type { FromSchema } from 'json-schema-to-ts';

export const applicationFlagsSchema = {
    $id: '#/components/schemas/applicationFlagsSchema',
    type: 'object',
    description:
        'The feature flags an application evaluated in the last 24 hours.',
    additionalProperties: false,
    required: ['flags', 'total', 'limit', 'offset'],
    properties: {
        flags: {
            type: 'array',
            description:
                'One entry per flag the application reported evaluations for. Flags in projects the caller cannot access are left out.',
            items: {
                type: 'object',
                additionalProperties: false,
                required: [
                    'name',
                    'project',
                    'yes',
                    'no',
                    'lastSeenAt',
                    'archived',
                    'stale',
                ],
                properties: {
                    name: {
                        type: 'string',
                        description: 'The name of the flag',
                        example: 'new-checkout',
                    },
                    project: {
                        type: 'string',
                        description: 'The id of the project the flag is in',
                        example: 'default',
                    },
                    yes: {
                        type: 'integer',
                        minimum: 0,
                        description:
                            'How many times the flag evaluated to enabled',
                        example: 760,
                    },
                    no: {
                        type: 'integer',
                        minimum: 0,
                        description:
                            'How many times the flag evaluated to disabled',
                        example: 240,
                    },
                    lastSeenAt: {
                        type: 'string',
                        format: 'date-time',
                        description:
                            'The start of the last hour the application reported evaluations of the flag in',
                        example: '2026-12-03T10:00:00.000Z',
                    },
                    archived: {
                        type: 'boolean',
                        description: 'Whether the flag is archived',
                        example: false,
                    },
                    stale: {
                        type: 'boolean',
                        description: 'Whether the flag is marked as stale',
                        example: false,
                    },
                },
            },
        },
        total: {
            type: 'integer',
            minimum: 0,
            description: 'How many flags match, across all pages',
            example: 42,
        },
        limit: {
            type: 'integer',
            description: 'The page size that was applied',
            example: 25,
        },
        offset: {
            type: 'integer',
            description: 'How many flags were skipped',
            example: 0,
        },
    },
    components: {},
} as const;

export type ApplicationFlagsSchema = FromSchema<typeof applicationFlagsSchema>;
