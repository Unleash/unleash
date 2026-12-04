import type { FromSchema } from 'json-schema-to-ts';
import { bulkRegistrationSchema } from './bulk-registration-schema.js';
import { dateSchema } from './date-schema.js';
import { clientMetricsEnvSchema } from './client-metrics-env-schema.js';
import { impactMetricsSchema } from './impact-metrics-schema.js';

export const bulkMetricsSchema = {
    $id: '#/components/schemas/bulkMetricsSchema',
    type: 'object',
    required: ['applications', 'metrics'],
    description:
        'A batch of application registrations and usage metrics accumulated by Edge or another compatible client. Entries with invalid application names are discarded individually. Other entries continue to be processed.',
    properties: {
        applications: {
            description: 'A list of applications registered by an Unleash SDK',
            type: 'array',
            items: {
                $ref: '#/components/schemas/bulkRegistrationSchema',
            },
        },
        metrics: {
            description:
                'a list of client usage metrics registered by downstream providers. (Typically Unleash Edge)',
            type: 'array',
            items: {
                $ref: '#/components/schemas/clientMetricsEnvSchema',
            },
        },
        impactMetrics: {
            description:
                'a list of custom impact metrics registered by downstream providers. (Typically Unleash Edge)',
            type: 'array',
            items: {
                $ref: '#/components/schemas/impactMetricsSchema',
            },
        },
        seenTokens: {
            description:
                'A list of API tokens observed by downstream providers. (Typically Unleash Edge)',
            type: 'array',
            items: {
                type: 'string',
            },
        },
    },
    components: {
        schemas: {
            bulkRegistrationSchema,
            dateSchema,
            clientMetricsEnvSchema,
            impactMetricsSchema,
        },
    },
} as const;
export type BulkMetricsSchema = FromSchema<typeof bulkMetricsSchema>;
