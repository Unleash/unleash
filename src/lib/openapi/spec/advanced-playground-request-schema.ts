import type { FromSchema } from 'json-schema-to-ts';
import { ALL } from '../../types/models/api-token.js';
import { sdkContextSchema } from './sdk-context-schema.js';

export const advancedPlaygroundRequestSchema = {
    $id: '#/components/schemas/advancedPlaygroundRequestSchema',
    description:
        'Data for the playground API to evaluate toggles in advanced mode with environment and context multi selection',
    type: 'object',
    required: ['environments', 'context'],
    properties: {
        environments: {
            type: 'array',
            items: {
                type: 'string',
                minLength: 1,
                pattern: '^[a-zA-Z0-9~_.-]+$',
            },
            minItems: 1,
            maxItems: 100,
            example: ['development', 'production'],
            description:
                'The environments to evaluate toggles in, at most 100 per request.',
        },
        projects: {
            description: 'A list of projects to check for toggles in.',
            oneOf: [
                {
                    type: 'array',
                    items: { type: 'string' },
                    example: ['my-project'],
                    description: 'A list of projects to check for toggles in.',
                },
                {
                    type: 'string',
                    enum: [ALL],
                    description: 'Check toggles in all projects.',
                },
            ],
        },
        context: {
            $ref: sdkContextSchema.$id,
        },
    },
    components: {
        schemas: {
            sdkContextSchema,
        },
    },
} as const;

export type AdvancedPlaygroundRequestSchema = FromSchema<
    typeof advancedPlaygroundRequestSchema
>;
