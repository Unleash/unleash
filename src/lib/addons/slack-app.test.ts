import { type IEvent, FEATURE_ENVIRONMENT_ENABLED } from '../events/index.js';
import SlackAppAddon from './slack-app.js';
import {
    type ChatPostMessageArguments,
    ErrorCode,
    type Methods,
} from '@slack/web-api';
import {
    type IAddonConfig,
    type IFlagKey,
    type IFlagResolver,
    serializeDates,
    SYSTEM_USER_ID,
} from '../types/index.js';
import type { IntegrationEventsService } from '../services/index.js';
const slackApiCalls: ChatPostMessageArguments[] = [];
import { vi } from 'vitest';

const loggerMock = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    fatal: vi.fn(),
};
const getLogger = vi.fn(() => loggerMock);

const registerEventMock = vi.fn();

const INTEGRATION_ID = 1337;
const ARGS: IAddonConfig = {
    getLogger,
    unleashUrl: 'http://some-url.com',
    integrationEventsService: {
        registerEvent: registerEventMock,
    } as unknown as IntegrationEventsService,
    flagResolver: { isEnabled: (_expName: IFlagKey) => false } as IFlagResolver,
    eventBus: {
        emit: vi.fn(),
    } as any,
};

let postMessage = vi.fn().mockImplementation((options: any) => {
    slackApiCalls.push(options);
    return Promise.resolve();
});

describe('SlackAppAddon', () => {
    let addon: SlackAppAddon;
    const accessToken = 'test-access-token';
    const mockError = {
        code: ErrorCode.PlatformError,
        data: {
            error: 'Platform error message',
        },
    };

    const event: IEvent = {
        id: 1,
        createdAt: new Date(),
        type: FEATURE_ENVIRONMENT_ENABLED,
        createdByUserId: SYSTEM_USER_ID,
        createdBy: 'some@user.com',
        project: 'default',
        featureName: 'some-toggle',
        environment: 'development',
        data: {
            name: 'some-toggle',
            enabled: false,
            type: 'release',
            strategies: [{ name: 'default' }],
        },
    };

    beforeEach(() => {
        vi.useFakeTimers();
        slackApiCalls.length = 0;
        postMessage.mockClear();
        registerEventMock.mockClear();
        addon = new SlackAppAddon(ARGS, () => {
            return {
                chat: {
                    postMessage,
                },
                on: vi.fn(),
            } as unknown as Methods;
        });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('should post message when feature is toggled', async () => {
        await addon.handleEvent(
            event,
            {
                accessToken,
                defaultChannels: 'general',
            },
            INTEGRATION_ID,
        );

        expect(slackApiCalls).toMatchObject([
            {
                channel: 'general',
                blocks: [
                    { text: { type: 'mrkdwn', verbatim: true } },
                    { type: 'actions' },
                ],
            },
        ]);
    });

    it('should post to all channels in defaultChannels', async () => {
        await addon.handleEvent(
            event,
            {
                accessToken,
                defaultChannels: 'general, another-channel-1',
            },
            INTEGRATION_ID,
        );

        expect(slackApiCalls.length).toBe(2);
        expect(slackApiCalls[0].channel).toBe('general');
        expect(slackApiCalls[1].channel).toBe('another-channel-1');
    });

    it('should post to all channels in tags', async () => {
        const eventWith2Tags: IEvent = {
            ...event,
            tags: [
                { type: 'slack', value: 'general' },
                { type: 'slack', value: 'another-channel-1' },
            ],
        };

        await addon.handleEvent(
            eventWith2Tags,
            {
                accessToken,
                defaultChannels: '',
            },
            INTEGRATION_ID,
        );

        expect(slackApiCalls.length).toBe(2);
        expect(slackApiCalls[0].channel).toBe('general');
        expect(slackApiCalls[1].channel).toBe('another-channel-1');
    });

    it('should concatenate defaultChannels and channels in tags to post to all unique channels found', async () => {
        const eventWith2Tags: IEvent = {
            ...event,
            tags: [
                { type: 'slack', value: 'general' },
                { type: 'slack', value: 'another-channel-1' },
            ],
        };

        await addon.handleEvent(
            eventWith2Tags,
            {
                accessToken,
                defaultChannels: 'another-channel-1, another-channel-2',
            },
            INTEGRATION_ID,
        );

        expect(slackApiCalls.length).toBe(3);
        expect(slackApiCalls[0].channel).toBe('general');
        expect(slackApiCalls[1].channel).toBe('another-channel-1');
        expect(slackApiCalls[2].channel).toBe('another-channel-2');
    });

    it('should not post a message if there are no tagged channels and no defaultChannels', async () => {
        await addon.handleEvent(
            event,
            {
                accessToken,
                defaultChannels: '',
            },
            INTEGRATION_ID,
        );

        expect(slackApiCalls.length).toBe(0);
    });

    it('should log error when an API call fails', async () => {
        postMessage = vi.fn().mockRejectedValue(mockError);

        await addon.handleEvent(
            event,
            {
                accessToken,
                defaultChannels: 'general',
            },
            INTEGRATION_ID,
        );

        expect(loggerMock.warn).toHaveBeenCalledWith(
            `All (1) Slack client calls failed with the following errors: A platform error occurred: ${JSON.stringify(mockError.data)}`,
        );
    });

    it('should handle rejections in chat.postMessage', async () => {
        const eventWith3Tags: IEvent = {
            ...event,
            tags: [
                { type: 'slack', value: 'general' },
                { type: 'slack', value: 'another-channel-1' },
                { type: 'slack', value: 'another-channel-2' },
            ],
        };

        postMessage = vi
            .fn()
            .mockResolvedValueOnce({ ok: true })
            .mockResolvedValueOnce({ ok: true })
            .mockRejectedValueOnce(mockError);

        await addon.handleEvent(
            eventWith3Tags,
            {
                accessToken,
                defaultChannels: '',
            },
            INTEGRATION_ID,
        );

        expect(postMessage).toHaveBeenCalledTimes(3);
        expect(loggerMock.warn).toHaveBeenCalledWith(
            `Some (1 of 3) Slack client calls failed. Errors: A platform error occurred: ${JSON.stringify(mockError.data)}`,
        );
    });

    it('should say which channel Slack could not find', async () => {
        postMessage = vi.fn().mockRejectedValueOnce({
            code: ErrorCode.PlatformError,
            data: { ok: false, error: 'channel_not_found' },
        });

        await addon.handleEvent(
            event,
            {
                accessToken,
                defaultChannels: 'team-rollouts',
            },
            INTEGRATION_ID,
        );

        expect(registerEventMock.mock.calls[0][0]).toMatchObject({
            state: 'failed',
            stateDetails:
                'All (1) Slack client calls failed with the following errors: Slack could not find the channel "team-rollouts". Check the spelling. A private channel needs the app invited to it in Slack.',
        });
    });

    it('should name only the channel that failed when another channel received the message', async () => {
        postMessage = vi
            .fn()
            .mockResolvedValueOnce({ ok: true })
            .mockRejectedValueOnce({
                code: ErrorCode.PlatformError,
                data: { ok: false, error: 'channel_not_found' },
            });

        await addon.handleEvent(
            event,
            {
                accessToken,
                defaultChannels: 'general, team-rollouts',
            },
            INTEGRATION_ID,
        );

        expect(registerEventMock.mock.calls[0][0]).toMatchObject({
            state: 'successWithErrors',
            stateDetails:
                'Some (1 of 2) Slack client calls failed. Errors: Slack could not find the channel "team-rollouts". Check the spelling. A private channel needs the app invited to it in Slack.',
        });
    });

    it('should list every channel Slack could not find in one sentence', async () => {
        const channelNotFound = {
            code: ErrorCode.PlatformError,
            data: { ok: false, error: 'channel_not_found' },
        };
        postMessage = vi
            .fn()
            .mockRejectedValueOnce(channelNotFound)
            .mockRejectedValueOnce(channelNotFound)
            .mockRejectedValueOnce(channelNotFound);

        await addon.handleEvent(
            event,
            {
                accessToken,
                defaultChannels: 'team-a, team-b, team-c',
            },
            INTEGRATION_ID,
        );

        expect(registerEventMock.mock.calls[0][0]).toMatchObject({
            state: 'failed',
            stateDetails:
                'All (3) Slack client calls failed with the following errors: Slack could not find the channels "team-a", "team-b", "team-c". Check the spelling. A private channel needs the app invited to it in Slack.',
        });
    });

    it('should report a channel Slack could not find together with other failures', async () => {
        const channelIsArchived = { ok: false, error: 'is_archived' };
        postMessage = vi
            .fn()
            .mockRejectedValueOnce({
                code: ErrorCode.PlatformError,
                data: channelIsArchived,
            })
            .mockRejectedValueOnce({
                code: ErrorCode.PlatformError,
                data: { ok: false, error: 'channel_not_found' },
            });

        await addon.handleEvent(
            event,
            {
                accessToken,
                defaultChannels: 'old-channel, team-rollouts',
            },
            INTEGRATION_ID,
        );

        expect(registerEventMock.mock.calls[0][0]).toMatchObject({
            state: 'failed',
            stateDetails: `All (2) Slack client calls failed with the following errors: Slack could not find the channel "team-rollouts". Check the spelling. A private channel needs the app invited to it in Slack. A platform error occurred: ${JSON.stringify(channelIsArchived)}`,
        });
    });

    test('Should call registerEvent', async () => {
        const eventWith2Tags: IEvent = {
            ...event,
            tags: [
                { type: 'slack', value: 'general' },
                { type: 'slack', value: 'another-channel-1' },
            ],
        };

        await addon.handleEvent(
            eventWith2Tags,
            {
                accessToken,
                defaultChannels: 'another-channel-1, another-channel-2',
            },
            INTEGRATION_ID,
        );

        expect(registerEventMock).toHaveBeenCalledTimes(1);
        expect(registerEventMock).toHaveBeenCalledWith({
            integrationId: INTEGRATION_ID,
            state: 'success',
            stateDetails: 'All (3) Slack client calls were successful.',
            event: serializeDates(eventWith2Tags),
            details: {
                channels: ['general', 'another-channel-1', 'another-channel-2'],
                message:
                    '*some@user.com* enabled *<http://some-url.com/projects/default/features/some-toggle|some-toggle>* for the *development* environment in project *<http://some-url.com/projects/default|default>*',
            },
        });
    });
});

describe('SlackAppAddon definition', () => {
    const addonWithFlag = (enabled: boolean) =>
        new SlackAppAddon({
            ...ARGS,
            flagResolver: {
                isEnabled: () => enabled,
            } as unknown as IFlagResolver,
        });

    it('should offer the paste-the-token installation while slackAppAuthV2 is off', () => {
        const { definition } = addonWithFlag(false);

        expect(definition).toMatchObject({
            installation: {
                url: 'https://app-for-slack.getunleash.io/install',
            },
        });
        expect(definition.serverInstallation).toBeUndefined();
    });

    it('should offer Install & connect instead while slackAppAuthV2 is on', () => {
        const { definition } = addonWithFlag(true);

        expect(definition).toMatchObject({
            serverInstallation: { path: 'slack-app/install' },
        });
        expect(definition.installation).toBeUndefined();
    });
});
