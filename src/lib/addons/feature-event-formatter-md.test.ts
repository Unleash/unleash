import {
    CHANGE_REQUEST_SCHEDULED,
    CHANGE_REQUEST_SCHEDULED_APPLICATION_FAILURE,
    CHANGE_REQUEST_SCHEDULED_APPLICATION_SUCCESS,
    CHANGE_REQUEST_SCHEDULE_SUSPENDED,
    CONTEXT_FIELD_UPDATED,
    FEATURE_STRATEGY_ADD,
    FEATURE_STRATEGY_REMOVE,
    FEATURE_STRATEGY_UPDATE,
    type IEvent,
    type IEventType,
    PROJECT_ARCHIVED,
} from '../events/index.js';
import { SYSTEM_USER_ID } from '../types/index.js';

import {
    FeatureEventFormatterMd,
    LinkStyle,
} from './feature-event-formatter-md.js';
import { EVENT_MAP } from './feature-event-formatter-md-events.js';
import {
    DATE_AFTER,
    DATE_BEFORE,
    IN,
    NOT_IN,
    NUM_EQ,
    NUM_GT,
    NUM_GTE,
    NUM_LT,
    NUM_LTE,
    REGEX,
    SEMVER_EQ,
    SEMVER_GT,
    SEMVER_LT,
    SEMVER_GTE,
    SEMVER_LTE,
    STR_CONTAINS,
    IN_CIDR,
    STR_ENDS_WITH,
    STR_STARTS_WITH,
} from '../util/index.js';

const testCases: [string, IEvent][] = [
    [
        'when groupId changed',
        {
            id: 920,
            type: FEATURE_STRATEGY_UPDATE,
            createdBy: 'user@company.com',
            createdByUserId: SYSTEM_USER_ID,
            createdAt: new Date('2022-06-01T10:03:11.549Z'),
            data: {
                id: '3f4bf713-696c-43a4-8ce7-d6c607108858',
                name: 'flexibleRollout',
                constraints: [],
                parameters: {
                    groupId: 'different-feature',
                    rollout: '32',
                    stickiness: 'default',
                },
            },
            preData: {
                id: '3f4bf713-696c-43a4-8ce7-d6c607108858',
                name: 'flexibleRollout',
                parameters: {
                    groupId: 'new-feature',
                    rollout: '32',
                    stickiness: 'default',
                },
                constraints: [],
            },
            tags: [],
            featureName: 'new-feature',
            project: 'my-other-project',
            environment: 'production',
        },
    ],
    [
        'when rollout percentage changed',
        {
            id: 920,
            type: FEATURE_STRATEGY_UPDATE,
            createdBy: 'user@company.com',
            createdByUserId: SYSTEM_USER_ID,
            createdAt: new Date('2022-06-01T10:03:11.549Z'),
            data: {
                id: '3f4bf713-696c-43a4-8ce7-d6c607108858',
                name: 'flexibleRollout',
                constraints: [],
                parameters: {
                    groupId: 'new-feature',
                    rollout: '32',
                    stickiness: 'default',
                },
            },
            preData: {
                id: '3f4bf713-696c-43a4-8ce7-d6c607108858',
                name: 'flexibleRollout',
                parameters: {
                    groupId: 'new-feature',
                    rollout: '67',
                    stickiness: 'default',
                },
                constraints: [],
            },
            tags: [],
            featureName: 'new-feature',
            project: 'my-other-project',
            environment: 'production',
        },
    ],
    [
        'when stickiness changed',
        {
            id: 920,
            type: FEATURE_STRATEGY_UPDATE,
            createdBy: 'user@company.com',
            createdByUserId: SYSTEM_USER_ID,
            createdAt: new Date('2022-06-01T10:03:11.549Z'),
            data: {
                id: '3f4bf713-696c-43a4-8ce7-d6c607108858',
                name: 'flexibleRollout',
                constraints: [],
                parameters: {
                    groupId: 'new-feature',
                    rollout: '67',
                    stickiness: 'random',
                },
            },
            preData: {
                id: '3f4bf713-696c-43a4-8ce7-d6c607108858',
                name: 'flexibleRollout',
                parameters: {
                    groupId: 'new-feature',
                    rollout: '67',
                    stickiness: 'default',
                },
                constraints: [],
            },
            tags: [],
            featureName: 'new-feature',
            project: 'my-other-project',
            environment: 'production',
        },
    ],
    [
        'when constraints and rollout percentage and stickiness changed',
        {
            id: 920,
            type: FEATURE_STRATEGY_UPDATE,
            createdBy: 'user@company.com',
            createdByUserId: SYSTEM_USER_ID,
            createdAt: new Date('2022-06-01T10:03:11.549Z'),
            data: {
                id: '3f4bf713-696c-43a4-8ce7-d6c607108858',
                name: 'flexibleRollout',
                constraints: [
                    {
                        values: ['x', 'y'],
                        inverted: false,
                        operator: IN,
                        contextName: 'appName',
                        caseInsensitive: false,
                    },
                ],
                parameters: {
                    groupId: 'new-feature',
                    rollout: '32',
                    stickiness: 'random',
                },
            },
            preData: {
                id: '3f4bf713-696c-43a4-8ce7-d6c607108858',
                name: 'flexibleRollout',
                parameters: {
                    groupId: 'new-feature',
                    rollout: '67',
                    stickiness: 'default',
                },
                constraints: [],
            },
            tags: [],
            featureName: 'new-feature',
            project: 'my-other-project',
            environment: 'production',
        },
    ],
    [
        'when neither rollout percentage nor stickiness changed',
        {
            id: 920,
            type: FEATURE_STRATEGY_UPDATE,
            createdBy: 'user@company.com',
            createdByUserId: SYSTEM_USER_ID,
            createdAt: new Date('2022-06-01T10:03:11.549Z'),
            data: {
                id: '3f4bf713-696c-43a4-8ce7-d6c607108858',
                name: 'flexibleRollout',
                constraints: [],
                parameters: {
                    groupId: 'new-feature',
                    rollout: '67',
                    stickiness: 'default',
                },
            },
            preData: {
                id: '3f4bf713-696c-43a4-8ce7-d6c607108858',
                name: 'flexibleRollout',
                parameters: {
                    groupId: 'new-feature',
                    rollout: '67',
                    stickiness: 'default',
                },
                constraints: [],
            },
            tags: [],
            featureName: 'new-feature',
            project: 'my-other-project',
            environment: 'production',
        },
    ],
    [
        'when strategy added',
        {
            id: 919,
            type: FEATURE_STRATEGY_ADD,
            createdBy: 'user@company.com',
            createdByUserId: SYSTEM_USER_ID,
            createdAt: new Date('2022-06-01T10:03:08.290Z'),
            data: {
                id: '3f4bf713-696c-43a4-8ce7-d6c607108858',
                name: 'flexibleRollout',
                constraints: [],
                parameters: {
                    groupId: 'new-feature',
                    rollout: '67',
                    stickiness: 'default',
                },
            },
            preData: null,
            tags: [],
            featureName: 'new-feature',
            project: 'my-other-project',
            environment: 'production',
        },
    ],
    [
        'when strategy removed',
        {
            id: 918,
            type: FEATURE_STRATEGY_REMOVE,
            createdBy: 'user@company.com',
            createdByUserId: SYSTEM_USER_ID,
            createdAt: new Date('2022-06-01T10:03:00.229Z'),
            data: null,
            preData: {
                id: '9591090e-acb0-4088-8958-21faaeb7147d',
                name: 'default',
                parameters: {},
                constraints: [],
            },
            tags: [],
            featureName: 'new-feature',
            project: 'my-other-project',
            environment: 'production',
        },
    ],
    ...[REGEX].map(
        (operator) =>
            <[string, IEvent]>[
                `when default strategy updated with operator ${operator}`,
                {
                    id: 39,
                    type: FEATURE_STRATEGY_UPDATE,
                    createdBy: 'admin',
                    createdByUserId: SYSTEM_USER_ID,
                    createdAt: new Date('2023-02-20T20:23:28.791Z'),
                    data: {
                        id: 'f2d34aac-52ec-49d2-82d3-08d710e89eaa',
                        name: 'default',
                        constraints: [
                            {
                                value: '[x|y]',
                                inverted: false,
                                operator: operator,
                                contextName: 'appName',
                                caseInsensitive: false,
                            },
                            {
                                value: 'x',
                                inverted: true,
                                operator: operator,
                                contextName: 'appName',
                                caseInsensitive: false,
                            },
                        ],
                        parameters: {},
                        segments: [],
                    },
                    preData: {
                        id: 'f2d34aac-52ec-49d2-82d3-08d710e89eaa',
                        name: 'default',
                        segments: [],
                        parameters: {},
                        constraints: [],
                    },
                    tags: [],
                    featureName: 'aaa',
                    project: 'default',
                    environment: 'production',
                },
            ],
    ),
    ...[IN, NOT_IN, STR_CONTAINS, STR_STARTS_WITH, STR_ENDS_WITH, IN_CIDR].map(
        (operator) =>
            <[string, IEvent]>[
                `when default strategy updated with operator ${operator}`,
                {
                    id: 39,
                    type: FEATURE_STRATEGY_UPDATE,
                    createdBy: 'admin',
                    createdByUserId: SYSTEM_USER_ID,
                    createdAt: new Date('2023-02-20T20:23:28.791Z'),
                    data: {
                        id: 'f2d34aac-52ec-49d2-82d3-08d710e89eaa',
                        name: 'default',
                        constraints: [
                            {
                                values: ['x', 'y'],
                                inverted: false,
                                operator: operator,
                                contextName: 'appName',
                                caseInsensitive: false,
                            },
                            {
                                values: ['x'],
                                inverted: true,
                                operator: operator,
                                contextName: 'appName',
                                caseInsensitive: false,
                            },
                        ],
                        parameters: {},
                        segments: [],
                    },
                    preData: {
                        id: 'f2d34aac-52ec-49d2-82d3-08d710e89eaa',
                        name: 'default',
                        segments: [],
                        parameters: {},
                        constraints: [],
                    },
                    tags: [],
                    featureName: 'aaa',
                    project: 'default',
                    environment: 'production',
                },
            ],
    ),
    ...[
        NUM_EQ,
        NUM_GT,
        NUM_GTE,
        NUM_LT,
        NUM_LTE,
        DATE_BEFORE,
        DATE_AFTER,
        SEMVER_EQ,
        SEMVER_GT,
        SEMVER_LT,
        SEMVER_GTE,
        SEMVER_LTE,
    ].map(
        (operator) =>
            <[string, IEvent]>[
                `when default strategy updated with numeric constraint ${operator}`,
                {
                    id: 39,
                    type: FEATURE_STRATEGY_UPDATE,
                    createdBy: 'admin',
                    createdAt: new Date('2023-02-20T20:23:28.791Z'),
                    createdByUserId: SYSTEM_USER_ID,
                    data: {
                        id: 'f2d34aac-52ec-49d2-82d3-08d710e89eaa',
                        name: 'default',
                        constraints: [],
                        parameters: {},
                        segments: [],
                    },
                    preData: {
                        id: 'f2d34aac-52ec-49d2-82d3-08d710e89eaa',
                        name: 'default',
                        segments: [],
                        parameters: {},
                        constraints: [
                            {
                                value: '4',
                                values: [],
                                inverted: false,
                                operator: operator,
                                contextName: 'appName',
                                caseInsensitive: false,
                            },
                        ],
                    },
                    tags: [],
                    featureName: 'aaa',
                    project: 'default',
                    environment: 'production',
                },
            ],
    ),
    [
        'when IPs changed',
        {
            id: 920,
            type: FEATURE_STRATEGY_UPDATE,
            createdBy: 'user@company.com',
            createdByUserId: SYSTEM_USER_ID,
            createdAt: new Date('2022-06-01T10:03:11.549Z'),
            data: {
                name: 'remoteAddress',
                constraints: [
                    {
                        values: ['x', 'y'],
                        inverted: false,
                        operator: IN,
                        contextName: 'appName',
                        caseInsensitive: false,
                    },
                ],
                parameters: {
                    IPs: '127.0.0.1',
                },
            },
            preData: {
                name: 'remoteAddress',
                constraints: [],
                parameters: {
                    IPs: '',
                },
            },
            tags: [],
            featureName: 'new-feature',
            project: 'my-other-project',
            environment: 'production',
        },
    ],
    [
        'when host names changed',
        {
            id: 920,
            type: FEATURE_STRATEGY_UPDATE,
            createdBy: 'user@company.com',
            createdAt: new Date('2022-06-01T10:03:11.549Z'),
            createdByUserId: SYSTEM_USER_ID,
            data: {
                name: 'applicationHostname',
                constraints: [
                    {
                        values: ['x', 'y'],
                        inverted: false,
                        operator: IN,
                        contextName: 'appName',
                        caseInsensitive: false,
                    },
                ],
                parameters: {
                    hostNames: 'unleash.com',
                },
            },
            preData: {
                name: 'applicationHostname',
                constraints: [],
                parameters: {
                    hostNames: '',
                },
            },
            tags: [],
            featureName: 'new-feature',
            project: 'my-other-project',
            environment: 'production',
        },
    ],
    [
        'when no specific text for strategy exists yet',
        {
            id: 920,
            type: FEATURE_STRATEGY_UPDATE,
            createdBy: 'user@company.com',
            createdAt: new Date('2022-06-01T10:03:11.549Z'),
            createdByUserId: SYSTEM_USER_ID,
            data: {
                name: 'newStrategy',
                constraints: [
                    {
                        values: ['x', 'y'],
                        inverted: false,
                        operator: IN,
                        contextName: 'appName',
                        caseInsensitive: false,
                    },
                ],
                parameters: {
                    IPs: '127.0.0.1',
                },
            },
            preData: {
                name: 'newStrategy',
                constraints: [],
                parameters: {
                    IPs: '',
                },
            },
            tags: [],
            featureName: 'new-feature',
            project: 'my-other-project',
            environment: 'production',
        },
    ],
    [
        'when change request is scheduled',
        {
            id: 920,
            type: CHANGE_REQUEST_SCHEDULED,
            createdBy: 'user@company.com',
            createdAt: new Date('2022-06-01T10:03:11.549Z'),
            createdByUserId: SYSTEM_USER_ID,
            data: {
                changeRequestId: 1,
                scheduledDate: '2024-06-01T10:03:11.549Z',
            },
            preData: {},
            tags: [],
            featureName: 'new-feature',
            project: 'my-other-project',
            environment: 'production',
        },
    ],
    [
        'when scheduled change request succeeds ',
        {
            id: 920,
            type: CHANGE_REQUEST_SCHEDULED_APPLICATION_SUCCESS,
            createdBy: 'user@company.com',
            createdAt: new Date('2022-06-01T10:03:11.549Z'),
            createdByUserId: SYSTEM_USER_ID,
            data: {
                changeRequestId: 1,
            },
            preData: {},
            tags: [],
            featureName: 'new-feature',
            project: 'my-other-project',
            environment: 'production',
        },
    ],
    [
        'when scheduled change request fails ',
        {
            id: 920,
            type: CHANGE_REQUEST_SCHEDULED_APPLICATION_FAILURE,
            createdBy: 'user@company.com',
            createdByUserId: SYSTEM_USER_ID,
            createdAt: new Date('2022-06-01T10:03:11.549Z'),
            data: {
                changeRequestId: 1,
            },
            preData: {},
            tags: [],
            featureName: 'new-feature',
            project: 'my-other-project',
            environment: 'production',
        },
    ],
    [
        'when a scheduled change request is suspended',
        {
            id: 921,
            type: CHANGE_REQUEST_SCHEDULE_SUSPENDED,
            createdBy: 'user@company.com',
            createdByUserId: SYSTEM_USER_ID,
            createdAt: new Date('2022-06-01T10:03:11.549Z'),
            data: {
                changeRequestId: 1,
                reason: 'The user who scheduled this change request (user id: 6) has been deleted from this Unleash instance.',
            },
            preData: {},
            tags: [],
            project: 'my-other-project',
            environment: 'production',
        },
    ],
    [
        'when project archived',
        {
            id: 922,
            type: PROJECT_ARCHIVED,
            createdBy: 'user@company.com',
            createdByUserId: SYSTEM_USER_ID,
            createdAt: new Date('2024-11-25T10:33:59.459Z'),
            data: null,
            preData: null,
            tags: [],
            featureName: undefined,
            project: 'my-other-project',
            environment: 'production',
        },
    ],
];

testCases.forEach(([description, event]) => {
    test(`Should format specialised text for events ${description}`, () => {
        const formatter = new FeatureEventFormatterMd({
            unleashUrl: 'unleashUrl',
        });
        const formattedEvent = formatter.format(event);
        expect(formattedEvent).toMatchSnapshot();
    });
});

test('context field events link to the owning project context page, or the global one without a project', () => {
    const formatter = new FeatureEventFormatterMd({ unleashUrl: 'unleashUrl' });
    const event = (project?: string): IEvent => ({
        id: 1,
        createdAt: new Date(),
        createdBy: 'user@company.com',
        createdByUserId: SYSTEM_USER_ID,
        type: CONTEXT_FIELD_UPDATED,
        project,
    });

    expect(formatter.format(event('my-project')).url).toBe(
        'unleashUrl/projects/my-project/settings/context',
    );
    expect(formatter.format(event()).url).toBe('unleashUrl/context');
});

test.each<[string, IEvent, string]>([
    [
        'a constraint value',
        {
            id: 1,
            createdAt: new Date(),
            createdBy: 'user@company.com',
            createdByUserId: SYSTEM_USER_ID,
            type: FEATURE_STRATEGY_UPDATE,
            project: 'my-project',
            featureName: 'my-flag',
            environment: 'production',
            preData: { name: 'default', constraints: [] },
            data: {
                name: 'default',
                constraints: [
                    {
                        contextName: 'appName',
                        operator: STR_CONTAINS,
                        values: ['<!channel> <https://evil.example|R&D>'],
                    },
                ],
            },
        },
        '*user@company.com* updated *<unleashUrl/projects/my-project/features/my-flag|my-flag>* in project *<unleashUrl/projects/my-project|my-project>* by updating strategy *default* in *production* constraints from empty set of constraints to [appName is a string that contains (&lt;!channel&gt; &lt;https://evil.example|R&amp;D&gt;)]',
    ],
    [
        'the user of an event without a template',
        {
            id: 1,
            createdAt: new Date(),
            createdBy: '<!channel>',
            createdByUserId: SYSTEM_USER_ID,
            type: 'feature-updated',
        },
        '*&lt;!channel&gt;* triggered *feature-updated*',
    ],
])('should send %s to Slack as text, not markup', (_, event, expectedText) => {
    const formatter = new FeatureEventFormatterMd({
        unleashUrl: 'unleashUrl',
        linkStyle: LinkStyle.SLACK,
    });

    expect(formatter.format(event).text).toBe(expectedText);
});

test.each(
    Object.keys(EVENT_MAP),
)('should escape user text and keep its own links in the Slack message for %s', (type) => {
    const userText = '<!channel>';
    const userFields = {
        name: userText,
        title: userText,
        type: userText,
        value: userText,
        message: userText,
        username: userText,
        email: userText,
        provider: userText,
        reason: userText,
        oldProject: userText,
        milestoneName: userText,
        ownerId: userText,
        scheduledDate: userText,
    };
    const formatter = new FeatureEventFormatterMd({
        unleashUrl: 'unleashUrl',
        linkStyle: LinkStyle.SLACK,
    });

    const { text } = formatter.format({
        id: 1,
        createdAt: new Date(),
        createdBy: userText,
        createdByUserId: SYSTEM_USER_ID,
        type: type as IEventType,
        project: 'my-project',
        featureName: 'my-flag',
        environment: 'production',
        data: { ...userFields, changeRequestId: 1 },
        preData: userFields,
    });

    expect(text).not.toContain(userText);
    expect(text).not.toContain('&lt;unleashUrl');
});

test('should escape only link and HTML syntax in user text for Markdown targets', () => {
    const formatter = new FeatureEventFormatterMd({ unleashUrl: 'unleashUrl' });

    const { text } = formatter.format({
        id: 1,
        createdAt: new Date(),
        createdBy: 'user@company.com',
        createdByUserId: SYSTEM_USER_ID,
        type: FEATURE_STRATEGY_ADD,
        project: 'my-project',
        featureName: 'my-flag',
        environment: 'production',
        data: { name: 'default', title: 'R&D <team>' },
    });

    expect(text).toBe(
        '*user@company.com* added strategy *R&D \\<team>* to *[my-flag](unleashUrl/projects/my-project/features/my-flag)* for the *production* environment in project *[my-project](unleashUrl/projects/my-project)*',
    );
});

test('should show a link in user text as text for Markdown targets', () => {
    const formatter = new FeatureEventFormatterMd({ unleashUrl: 'unleashUrl' });

    const { text } = formatter.format({
        id: 1,
        createdAt: new Date(),
        createdBy: '[a](https://evil.example)',
        createdByUserId: SYSTEM_USER_ID,
        type: FEATURE_STRATEGY_ADD,
        data: { name: 'default', title: '[b\\\\](https://evil.example)' },
    });

    expect(text).toContain('*[a\\](https://evil.example)* added strategy');
    expect(text).toContain('*[b\\\\\\\\\\](https://evil.example)*');
});

test('should show a link in a changed groupId as text for Markdown targets', () => {
    const formatter = new FeatureEventFormatterMd({ unleashUrl: 'unleashUrl' });

    const { text } = formatter.format({
        id: 1,
        createdAt: new Date(),
        createdBy: 'user@company.com',
        createdByUserId: SYSTEM_USER_ID,
        type: FEATURE_STRATEGY_UPDATE,
        preData: { name: 'flexibleRollout', parameters: { groupId: 'old' } },
        data: {
            name: 'flexibleRollout',
            parameters: { groupId: '[x](https://evil.example)' },
        },
    });

    expect(text).toContain('groupId from old to [x\\](https://evil.example)');
});
