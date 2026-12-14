import type { FromSchema } from 'json-schema-to-ts';

export const slackAppTokenChannelsSchema = {
    $id: '#/components/schemas/slackAppTokenChannelsSchema',
    description:
        'What Unleash needs to list Slack channels for an integration that is not saved yet.',
    type: 'object',
    additionalProperties: false,
    required: ['accessToken'],
    properties: {
        accessToken: {
            type: 'string',
            description: 'The bot token to list channels with',
            example: 'xoxb-1234',
        },
        projectId: {
            type: 'string',
            description:
                'The project the integration is being created in. Without it, listing channels needs instance-wide integration permissions.',
            example: 'default',
        },
    },
    components: {},
} as const;

export type SlackAppTokenChannelsSchema = FromSchema<
    typeof slackAppTokenChannelsSchema
>;
