/**
 * What the browser remembers about surveys. Whether a survey may show is
 * decided in useSurveyScheduler.
 * - Interaction: the user submitted or dismissed the survey. Answering some
 *   questions and leaving does not count.
 * - Grace period: starts after any survey interaction, or once PNPS is due,
 *   and lasts 7 days.
 * - Impressions: how many page loads a survey appeared on.
 * - Occurrences: how many times the scheduler counted the trigger of a
 *   survey.
 */
import {
    createUserSetting,
    type ServerBackedOption,
} from 'utils/createUserSetting';
import { toLocalStorageName } from 'utils/localStorageName';
import { isPlainObject } from 'utils/plainObject';
import { getLocalStorageItem } from 'utils/storage';
import { serverBackedSettings } from 'component/userSettings/serverBackedKeys';

const MAX_INTERACTIONS = 50;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

type Counts = Record<string, number>;

const { feedbackSurveys } = serverBackedSettings;

const interactions = (options: ServerBackedOption) =>
    createUserSetting<string[]>(
        feedbackSurveys.interactions.key,
        [...feedbackSurveys.interactions.defaultValue],
        options,
    );

const gracePeriod = (options: ServerBackedOption) =>
    createUserSetting<string>(
        feedbackSurveys.gracePeriod.key,
        feedbackSurveys.gracePeriod.defaultValue,
        {
            ...options,
            timeToLive: SEVEN_DAYS_MS,
        },
    );

const impressions = (options: ServerBackedOption) =>
    createUserSetting<Counts>(
        feedbackSurveys.impressions.key,
        { ...feedbackSurveys.impressions.defaultValue },
        options,
    );

const occurrences = (options: ServerBackedOption) =>
    createUserSetting<Counts>(
        feedbackSurveys.occurrences.key,
        { ...feedbackSurveys.occurrences.defaultValue },
        options,
    );

const storedValue = (key: string): unknown =>
    getLocalStorageItem(toLocalStorageName(key));

const toFlagNames = (value: unknown): string[] =>
    Array.isArray(value)
        ? value.filter((name): name is string => typeof name === 'string')
        : [];

const toCounts = (value: unknown): Counts =>
    isPlainObject(value)
        ? Object.fromEntries(
              Object.entries(value).filter(
                  (entry): entry is [string, number] =>
                      typeof entry[1] === 'number',
              ),
          )
        : {};

const increment = (value: unknown, flagName: string): Counts => {
    const counts = toCounts(value);
    return { ...counts, [flagName]: (counts[flagName] ?? 0) + 1 };
};

export const hasInteractedWithSurvey = (flagName: string): boolean =>
    toFlagNames(storedValue(feedbackSurveys.interactions.key)).includes(
        flagName,
    );

export const isInSurveyGracePeriod = (): boolean =>
    storedValue(feedbackSurveys.gracePeriod.key) === 'active';

export const surveyImpressionCount = (flagName: string): number =>
    toCounts(storedValue(feedbackSurveys.impressions.key))[flagName] ?? 0;

export const startSurveyGracePeriod = (options: ServerBackedOption): void => {
    gracePeriod(options).setValue('active');
};

export const recordSurveyInteraction = (
    flagName: string,
    options: ServerBackedOption,
): void => {
    interactions(options).setValue((current) =>
        [...toFlagNames(current).filter((name) => name !== flagName), flagName]
            // Only the newest names are kept so the list can't grow forever.
            .slice(-MAX_INTERACTIONS),
    );
    startSurveyGracePeriod(options);
};

// Re-renders and route changes must not count as new impressions.
const recordedThisPageLoad = new Set<string>();

export const recordSurveyImpression = (
    flagName: string,
    options: ServerBackedOption,
): void => {
    if (recordedThisPageLoad.has(flagName)) {
        return;
    }
    recordedThisPageLoad.add(flagName);
    impressions(options).setValue((current) => increment(current, flagName));
};

export const surveyOccurrenceCount = (flagName: string): number =>
    toCounts(storedValue(feedbackSurveys.occurrences.key))[flagName] ?? 0;

export const recordSurveyOccurrence = (
    flagName: string,
    options: ServerBackedOption,
): void => {
    occurrences(options).setValue((current) => increment(current, flagName));
};
