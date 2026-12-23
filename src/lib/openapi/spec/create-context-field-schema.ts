import type { FromSchema } from 'json-schema-to-ts';
import { updateContextFieldSchema } from './update-context-field-schema.js';

export const createContextFieldSchema = {
    ...updateContextFieldSchema,
    $id: '#/components/schemas/createContextFieldSchema',
    description: 'Data used to create a context field configuration.',
    required: ['name'],
    properties: {
        ...updateContextFieldSchema.properties,
        name: {
            description: 'The name of the context field.',
            type: 'string',
            example: 'subscriptionTier',
        },
        project: {
            description:
                'The project that owns this context field. Omit it to create a global context field that every project can use. The project cannot be changed after the field is created.',
            type: 'string',
            example: 'my-project',
        },
    },
} as const;

export type CreateContextFieldSchema = FromSchema<
    typeof createContextFieldSchema
>;
