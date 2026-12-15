import type { FromQueryParams } from '../util/from-query-params.js';

export const applicationFlagsQueryParameters = [
    {
        name: 'environment',
        schema: {
            type: 'string',
            example: 'production',
        },
        description:
            'Only count evaluations reported in this environment. All environments together when missing.',
        in: 'query',
    },
    {
        name: 'query',
        schema: {
            type: 'string',
            example: 'checkout',
        },
        description: 'The search query for the flag name',
        in: 'query',
    },
    {
        name: 'offset',
        schema: {
            type: 'string',
            example: '25',
        },
        description:
            'The number of flags to skip when returning a page. By default it is set to 0.',
        in: 'query',
    },
    {
        name: 'limit',
        schema: {
            type: 'string',
            example: '25',
        },
        description:
            'The number of flags to return in a page. By default it is set to 25. Values above 100 fall back to 25.',
        in: 'query',
    },
    {
        name: 'sortBy',
        schema: {
            type: 'string',
            example: 'total',
        },
        description:
            'The field to sort the flags by: `name`, `total` (all evaluations) or `lastSeenAt`. By default it is set to "name".',
        in: 'query',
    },
    {
        name: 'sortOrder',
        schema: {
            type: 'string',
            example: 'desc',
        },
        description:
            'The sort order, `asc` or `desc`. By default it is set to "asc".',
        in: 'query',
    },
] as const;

export type ApplicationFlagsQueryParameters = Partial<
    FromQueryParams<typeof applicationFlagsQueryParameters>
>;
