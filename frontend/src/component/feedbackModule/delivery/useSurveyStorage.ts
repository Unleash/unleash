import { useMemo } from 'react';
import { useUiFlag } from 'hooks/useUiFlag';
import * as surveyStorage from './surveyStorage.ts';
import type { SurveyStore } from './useSurveyScheduler.ts';

export interface SurveyStorage extends SurveyStore {
    recordSurveyImpression: (flagName: string) => void;
    recordSurveyInteraction: (flagName: string) => void;
}

export const useSurveyStorage = (): SurveyStorage => {
    const isServerBacked = Boolean(useUiFlag('userSettings'));

    return useMemo(() => {
        const options = { isServerBacked };
        return {
            hasInteractedWithSurvey: surveyStorage.hasInteractedWithSurvey,
            isInSurveyGracePeriod: surveyStorage.isInSurveyGracePeriod,
            surveyImpressionCount: surveyStorage.surveyImpressionCount,
            surveyOccurrenceCount: surveyStorage.surveyOccurrenceCount,
            recordSurveyOccurrence: (flagName) =>
                surveyStorage.recordSurveyOccurrence(flagName, options),
            recordSurveyImpression: (flagName) =>
                surveyStorage.recordSurveyImpression(flagName, options),
            recordSurveyInteraction: (flagName) =>
                surveyStorage.recordSurveyInteraction(flagName, options),
        };
    }, [isServerBacked]);
};
