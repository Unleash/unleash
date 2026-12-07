import type { FromSchema } from 'json-schema-to-ts';
import { tagSchema } from './tag-schema.js';

export const tagRequestSchema = {
    $id: '#/components/schemas/tagRequestSchema',
    type: 'object',
    description:
        'A [tag](https://docs.getunleash.io/concepts/feature-flags#tags) to add to or remove from a feature flag.',
    additionalProperties: false,
    required: ['value', 'type'],
    properties: {
        value: tagSchema.properties.value,
        type: tagSchema.properties.type,
        color: {
            ...tagSchema.properties.color,
            deprecated: true, // todo(v9): remove this property
            description:
                'Deprecated: this value is ignored. A tag gets its color from its tag type.',
        },
    },
    components: {},
} as const;

export type TagRequestSchema = FromSchema<typeof tagRequestSchema>;
