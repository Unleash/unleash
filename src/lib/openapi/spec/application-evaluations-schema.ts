import type { FromSchema } from 'json-schema-to-ts';

export const applicationEvaluationsSchema = {
    $id: '#/components/schemas/applicationEvaluationsSchema',
    type: 'object',
    description:
        'How many times an application evaluated feature flags, per environment and time bucket.',
    additionalProperties: false,
    required: ['evaluations'],
    properties: {
        evaluations: {
            type: 'array',
            description:
                'One entry per environment and time bucket that has evaluations. Buckets are one hour wide for the last 48 hours and one day wide further back.',
            items: {
                type: 'object',
                additionalProperties: false,
                required: ['environment', 'timestamp', 'count'],
                properties: {
                    environment: {
                        type: 'string',
                        description:
                            'The environment the evaluations were reported in',
                        example: 'production',
                    },
                    timestamp: {
                        type: 'string',
                        format: 'date-time',
                        description: 'The start of the time bucket',
                        example: '2026-12-01T10:00:00.000Z',
                    },
                    count: {
                        type: 'integer',
                        minimum: 0,
                        description:
                            'The number of flag evaluations in the bucket, enabled and disabled results together',
                        example: 1520,
                    },
                },
            },
        },
    },
    components: {},
} as const;

export type ApplicationEvaluationsSchema = FromSchema<
    typeof applicationEvaluationsSchema
>;
