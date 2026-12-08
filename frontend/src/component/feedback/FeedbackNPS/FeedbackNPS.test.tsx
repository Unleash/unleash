import { useContext } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FlagProvider, { type IToggle } from '@unleash/proxy-client-react';
import { render } from 'utils/testRenderer';
import {
    recordSavedUserSettings,
    testServerRoute,
    testServerSetup,
} from 'utils/testServer';
import { testUnleashClient } from 'utils/testUnleashClient';
import UIContext from 'contexts/UIContext';
import { FeedbackProvider } from 'component/feedbackModule/delivery/FeedbackProvider';
import { FeedbackSurvey } from 'component/feedbackModule/delivery/FeedbackSurvey';
import type { TriggerObserver } from 'component/feedbackModule/observers/observeTriggers';
import { isInSurveyGracePeriod } from 'component/feedbackModule/delivery/surveyStorage';
import { surveyFlag } from 'component/feedbackModule/delivery/testSurveyFlag';
import { FeedbackNPS } from './FeedbackNPS.tsx';

const server = testServerSetup();

const PNPS_PROMPT = 'Hi. Do you have 2 minutes to help us improve Unleash?';

const observeHomePage: TriggerObserver = (_triggers, onTrigger) => {
    onTrigger({ on: 'page', path: '/' });
    return () => {};
};

const TriggerPNPS = () => {
    const { setShowFeedback } = useContext(UIContext);
    return (
        <button type='button' onClick={() => setShowFeedback(true)}>
            Trigger PNPS
        </button>
    );
};

const renderSurveys = (flags: IToggle[]) => {
    const client = testUnleashClient(flags);
    const view = render(
        <FlagProvider unleashClient={client} startClient={false}>
            <FeedbackProvider
                identifyUser={() => undefined}
                observeTriggers={observeHomePage}
            >
                <FeedbackSurvey />
            </FeedbackProvider>
            <FeedbackNPS openUrl='https://feedback.example.com' />
            <TriggerPNPS />
        </FlagProvider>,
    );
    return { client, ...view };
};

const triggerPNPS = () =>
    userEvent.click(screen.getByRole('button', { name: 'Trigger PNPS' }));

// PNPS only acts once the user's feedback history has loaded.
const triggerHeldBackPNPS = async () => {
    await triggerPNPS();
    await waitFor(() => expect(isInSurveyGracePeriod()).toBe(true));
};

describe('FeedbackNPS', () => {
    beforeEach(() => {
        window.localStorage.clear();
        testServerRoute(server, '/api/admin/ui-config', {
            flags: { feedbackModuleDisplaySurvey: true },
        });
        testServerRoute(server, '/api/admin/user', {
            user: { id: 1, name: 'Test User', email: 'test@test.com' },
            permissions: [],
            feedback: [],
            splash: {},
        });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('keeps feedback module surveys away once PNPS is shown', async () => {
        const { unmount } = renderSurveys([]);
        await triggerPNPS();
        expect(await screen.findByText(PNPS_PROMPT)).toBeInTheDocument();
        unmount();

        renderSurveys([surveyFlag('survey-a', 'Survey A')]);

        expect(screen.queryByText('Survey A')).not.toBeInTheDocument();
    });

    it('waits for the next trigger when a survey is already shown', async () => {
        renderSurveys([surveyFlag('survey-a', 'Survey A')]);
        await screen.findByText('Survey A');

        await triggerHeldBackPNPS();
        expect(screen.queryByText(PNPS_PROMPT)).not.toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Close' }));
        expect(screen.queryByText(PNPS_PROMPT)).not.toBeInTheDocument();

        await triggerPNPS();
        expect(await screen.findByText(PNPS_PROMPT)).toBeInTheDocument();
    });

    it('saves the survey grace period to user settings when they are on', async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
        testServerRoute(server, '/api/admin/ui-config', {
            flags: { feedbackModuleDisplaySurvey: true, userSettings: true },
        });
        const saved = recordSavedUserSettings(server);
        renderSurveys([]);

        await triggerPNPS();

        await waitFor(() =>
            expect(saved).toContainEqual({
                'feedback-module-survey-grace:v1': {
                    value: 'active',
                    expiresAt: '2026-01-08T00:00:00.000Z',
                },
            }),
        );
    });

    it('keeps the survey grace period only in local storage when user settings are off', async () => {
        const saved = recordSavedUserSettings(server);
        renderSurveys([]);

        await triggerPNPS();

        await waitFor(() => expect(isInSurveyGracePeriod()).toBe(true));
        expect(saved).toEqual([]);
    });

    it('keeps feedback module surveys away after PNPS was held back', async () => {
        const { unmount } = renderSurveys([surveyFlag('survey-a', 'Survey A')]);
        await screen.findByText('Survey A');
        await triggerHeldBackPNPS();
        unmount();

        renderSurveys([surveyFlag('survey-b', 'Survey B')]);

        expect(screen.queryByText('Survey B')).not.toBeInTheDocument();
    });
});
