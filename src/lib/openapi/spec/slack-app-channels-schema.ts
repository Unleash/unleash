import type { FromSchema } from 'json-schema-to-ts';

export const slackAppChannelsSchema = {
    $id: '#/components/schemas/slackAppChannelsSchema',
    description: 'The Slack channels the App for Slack bot can see.',
    type: 'object',
    additionalProperties: false,
    required: ['channels'],
    properties: {
        channels: {
            type: 'array',
            description:
                'Names of the channels the bot token can see: every public channel, and the private channels the bot was invited to.',
            items: {
                type: 'string',
            },
            example: ['general', 'feature-flags'],
        },
    },
    components: {},
} as const;

export type SlackAppChannelsSchema = FromSchema<typeof slackAppChannelsSchema>;
