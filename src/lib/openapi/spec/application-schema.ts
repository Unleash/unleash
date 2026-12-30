import type { FromSchema } from 'json-schema-to-ts';
import { applicationLinkedTokenSchema } from './application-linked-token-schema.js';
import { applicationUsageSchema } from './application-usage-schema.js';

export const applicationSchema = {
    $id: '#/components/schemas/applicationSchema',
    type: 'object',
    description:
        "Data about an application that's connected to Unleash via an SDK.",
    additionalProperties: false,
    required: ['appName'],
    properties: {
        appName: {
            description: 'Name of the application',
            type: 'string',
            example: 'accounting',
        },
        sdkVersion: {
            description:
                'Which SDK and version the application reporting uses. Typically represented as `<identifier>:<version>`',
            type: 'string',
            example: 'unleash-client-java:8.0.0',
        },
        strategies: {
            description:
                'Which [strategies](https://docs.getunleash.io/concepts#activation-strategies) the application has loaded. Useful when trying to figure out if your [custom strategy](https://docs.getunleash.io/concepts/activation-strategies#custom-strategies) has been loaded in the SDK',
            type: 'array',
            items: {
                type: 'string',
            },
            example: ['standard', 'gradualRollout', 'mySpecialCustomStrategy'],
        },
        description: {
            description:
                'Extra information added about the application reporting the metrics. Only present if added via the Unleash Admin interface',
            type: 'string',
            example: 'Application for reporting page visits',
        },
        url: {
            description:
                'A link to reference the application reporting the metrics. Could for instance be a GitHub link to the repository of the application',
            type: 'string',
            example: 'https://github.com/Unleash/unleash-proxy-client-js',
        },
        color: {
            description: `The CSS color that is used to color the application's entry in the application list`,
            type: 'string',
            example: 'red',
        },
        icon: {
            description: `An URL to an icon file to be used for the applications's entry in the application list`,
            type: 'string',
            example: 'https://github.com/favicon.ico',
        },
        usage: {
            description: 'The list of projects the application has been using.',
            type: 'array',
            items: {
                $ref: '#/components/schemas/applicationUsageSchema',
            },
        },
        connectedEnvironments: {
            description:
                'The environments where the application had an instance in the last 24 hours or evaluated a flag recently. Returned by the list of applications when the `applicationOverview` flag is enabled.',
            type: 'array',
            items: { type: 'string' },
            example: ['development', 'production'],
        },
        linkedTokens: {
            description:
                'The API tokens linked to the application that you can read. Returned by the list of applications when the `applicationOverview` flag is enabled.',
            type: 'array',
            items: {
                $ref: '#/components/schemas/applicationLinkedTokenSchema',
            },
        },
    },
    components: {
        applicationLinkedTokenSchema,
        applicationUsageSchema,
    },
} as const;

export type ApplicationSchema = FromSchema<typeof applicationSchema>;
