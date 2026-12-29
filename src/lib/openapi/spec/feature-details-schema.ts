import type { FromSchema } from 'json-schema-to-ts';
import { featureSchema } from './feature-schema.js';

export const featureDetailsSchema = {
    ...featureSchema,
    $id: '#/components/schemas/featureDetailsSchema',
    description: 'Feature details with optional projections.',
    properties: {
        ...featureSchema.properties,
        collaborators: {
            type: 'object',
            deprecated: true,
            required: ['users'],
            description:
                'Users who changed this feature. Automatic inclusion in GET feature details is deprecated. Request `?projections=collaborators` now to keep receiving collaborators when the default changes in v9.',
            properties: {
                users: {
                    description:
                        'Users who changed this feature, most recent first.',
                    type: 'array',
                    items: {
                        type: 'object',
                        required: ['id', 'name', 'imageUrl'],
                        description: 'A simple representation of a user.',
                        properties: {
                            id: {
                                description: "The user's id",
                                type: 'integer',
                                example: 123,
                            },
                            name: {
                                description:
                                    "The user's name, username, or email (prioritized in that order). If none of those are present, this property will be set to the string `unknown`",
                                type: 'string',
                                example: 'User',
                            },
                            imageUrl: {
                                description: `The URL to the user's profile image`,
                                type: 'string',
                                example: 'https://example.com/242x200.png',
                            },
                        },
                    },
                },
            },
        },
    },
} as const;

export type FeatureDetailsSchema = FromSchema<
    typeof featureDetailsSchema,
    { keepDefaultedPropertiesOptional: true }
>;
