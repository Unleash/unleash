import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { waitFor } from '@testing-library/react';
import { recordSavedUserSettings, testServerSetup } from 'utils/testServer';

type SurveyStorage = typeof import('./surveyStorage');

const loadPage = async (): Promise<SurveyStorage> => {
    vi.resetModules();
    return import('./surveyStorage');
};

const server = testServerSetup();

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const localOnly = { isServerBacked: false };
const serverBacked = { isServerBacked: true };

const INTERACTIONS_RAW_KEY =
    ':feedback-module-survey-interactions:v1:localStorage:v2';
const IMPRESSIONS_RAW_KEY =
    ':feedback-module-survey-impressions:v1:localStorage:v2';
const OCCURRENCES_RAW_KEY =
    ':feedback-module-survey-occurrences:v1:localStorage:v2';

const seedRaw = (key: string, value: unknown) =>
    window.localStorage.setItem(key, JSON.stringify({ value, expiry: null }));

const interactWithMany = (storage: SurveyStorage, count: number) => {
    for (let index = 1; index <= count; index++) {
        storage.recordSurveyInteraction(`survey-${index}`, localOnly);
    }
};

describe('surveyStorage', () => {
    beforeEach(() => {
        window.localStorage.clear();
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    test('remembers an interaction across page loads', async () => {
        const firstPage = await loadPage();
        expect(firstPage.hasInteractedWithSurvey('survey-a')).toBe(false);

        firstPage.recordSurveyInteraction('survey-a', localOnly);

        const nextPage = await loadPage();
        expect(nextPage.hasInteractedWithSurvey('survey-a')).toBe(true);
        expect(nextPage.hasInteractedWithSurvey('survey-b')).toBe(false);
    });

    test('keeps the grace period for 7 days after an interaction', async () => {
        const storage = await loadPage();
        expect(storage.isInSurveyGracePeriod()).toBe(false);

        storage.recordSurveyInteraction('survey-a', localOnly);

        vi.advanceTimersByTime(SEVEN_DAYS_MS - 1);
        expect(storage.isInSurveyGracePeriod()).toBe(true);

        vi.advanceTimersByTime(2);
        expect(storage.isInSurveyGracePeriod()).toBe(false);
    });

    test('starts the grace period without an interaction', async () => {
        const storage = await loadPage();

        storage.startSurveyGracePeriod(localOnly);

        expect(storage.isInSurveyGracePeriod()).toBe(true);
        expect(storage.hasInteractedWithSurvey('survey-a')).toBe(false);
    });

    test('counts one impression per page load', async () => {
        const firstPage = await loadPage();
        for (let render = 0; render < 5; render++) {
            firstPage.recordSurveyImpression('survey-a', localOnly);
        }

        expect(firstPage.surveyImpressionCount('survey-a')).toBe(1);

        const secondPage = await loadPage();
        secondPage.recordSurveyImpression('survey-a', localOnly);
        secondPage.recordSurveyImpression('survey-a', localOnly);

        expect(secondPage.surveyImpressionCount('survey-a')).toBe(2);
        expect(secondPage.surveyImpressionCount('survey-b')).toBe(0);
    });

    test('forgets the oldest interaction once 50 are remembered', async () => {
        const storage = await loadPage();
        interactWithMany(storage, 50);
        expect(storage.hasInteractedWithSurvey('survey-1')).toBe(true);

        storage.recordSurveyInteraction('survey-51', localOnly);

        expect(storage.hasInteractedWithSurvey('survey-1')).toBe(false);
        expect(storage.hasInteractedWithSurvey('survey-51')).toBe(true);
    });

    test('remembers a survey interacted with twice only once', async () => {
        const storage = await loadPage();
        interactWithMany(storage, 50);

        storage.recordSurveyInteraction('survey-50', localOnly);

        expect(storage.hasInteractedWithSurvey('survey-1')).toBe(true);
    });

    test('counts the occurrences of each survey across page loads', async () => {
        const firstPage = await loadPage();
        firstPage.recordSurveyOccurrence('survey-a', localOnly);
        firstPage.recordSurveyOccurrence('survey-a', localOnly);

        const nextPage = await loadPage();
        nextPage.recordSurveyOccurrence('survey-a', localOnly);

        expect(nextPage.surveyOccurrenceCount('survey-a')).toBe(3);
        expect(nextPage.surveyOccurrenceCount('survey-b')).toBe(0);
    });

    test('treats corrupted storage as empty', async () => {
        seedRaw(INTERACTIONS_RAW_KEY, { 'survey-a': true });
        seedRaw(IMPRESSIONS_RAW_KEY, { 'survey-a': '5' });
        seedRaw(OCCURRENCES_RAW_KEY, { 'survey-a': '5' });

        const storage = await loadPage();

        expect(storage.hasInteractedWithSurvey('survey-a')).toBe(false);
        expect(storage.surveyImpressionCount('survey-a')).toBe(0);
        expect(storage.surveyOccurrenceCount('survey-a')).toBe(0);
    });

    test('replaces corrupted storage when the user interacts with a survey', async () => {
        seedRaw(INTERACTIONS_RAW_KEY, { 'survey-a': true });
        const storage = await loadPage();

        storage.recordSurveyInteraction('survey-b', localOnly);

        expect(storage.hasInteractedWithSurvey('survey-b')).toBe(true);
    });
});

describe('surveyStorage with user settings', () => {
    beforeEach(() => {
        window.localStorage.clear();
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    test('saves an interaction and its 7-day grace period to user settings', async () => {
        const saved = recordSavedUserSettings(server);
        const storage = await loadPage();

        storage.recordSurveyInteraction('survey-a', serverBacked);

        await waitFor(() => expect(saved).toHaveLength(2));
        expect(saved).toContainEqual({
            'feedback-module-survey-interactions:v1': {
                value: ['survey-a'],
            },
        });
        expect(saved).toContainEqual({
            'feedback-module-survey-grace:v1': {
                value: 'active',
                expiresAt: '2026-01-08T00:00:00.000Z',
            },
        });
    });

    test('saves only the writes made with user settings on', async () => {
        const saved = recordSavedUserSettings(server);
        const storage = await loadPage();

        storage.recordSurveyInteraction('survey-a', localOnly);
        storage.recordSurveyImpression('survey-a', localOnly);
        storage.recordSurveyOccurrence('survey-a', localOnly);
        storage.startSurveyGracePeriod(serverBacked);

        await waitFor(() =>
            expect(saved).toEqual([
                {
                    'feedback-module-survey-grace:v1': {
                        value: 'active',
                        expiresAt: '2026-01-08T00:00:00.000Z',
                    },
                },
            ]),
        );
        expect(storage.hasInteractedWithSurvey('survey-a')).toBe(true);
    });
});
