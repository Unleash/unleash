import type { FromSchema } from 'json-schema-to-ts';

export const applicationLinkedTokenSchema = {
    $id: '#/components/schemas/applicationLinkedTokenSchema',
    type: 'object',
    description:
        'Where, for which projects and until when an API token linked to an application is valid.',
    additionalProperties: false,
    required: ['environment', 'expiresAt', 'projects'],
    properties: {
        environment: {
            description: 'The environment the token has access to.',
            type: 'string',
            example: 'development',
        },
        expiresAt: {
            description: `The token's expiration date. NULL if the token doesn't have an expiration set.`,
            type: 'string',
            format: 'date-time',
            nullable: true,
            example: '2023-04-19T08:15:14.000Z',
        },
        projects: {
            description:
                'The projects the token has access to. `*` means all projects.',
            type: 'array',
            items: { type: 'string' },
            example: ['developerexperience', 'enterprisegrowth'],
        },
    },
    components: {},
} as const;

export type ApplicationLinkedTokenSchema = FromSchema<
    typeof applicationLinkedTokenSchema
>;
