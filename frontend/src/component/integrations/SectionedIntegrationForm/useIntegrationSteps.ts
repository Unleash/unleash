import { useState } from 'react';
import {
    type IIntegrationSection,
    REVIEW_STEP_ID,
} from './integrationSections.ts';

type StepOrder = 'sequential' | 'free';

export const useIntegrationSteps = (
    sections: IIntegrationSection[],
    order: StepOrder,
) => {
    const stepIds = [...sections.map(({ id }) => id), REVIEW_STEP_ID];
    const startStepId = order === 'sequential' ? stepIds[0] : REVIEW_STEP_ID;
    const [openStepId, setOpenStepId] = useState<string | undefined>(
        startStepId,
    );
    const [furthestStepId, setFurthestStepId] = useState(startStepId);

    const indexOf = (stepId: string) => stepIds.indexOf(stepId);
    const furthestIndex = indexOf(furthestStepId);
    const hasReachedReview = furthestStepId === REVIEW_STEP_ID;

    const openStep = (stepId: string) => {
        setOpenStepId(stepId);
        setFurthestStepId((furthest) =>
            indexOf(stepId) > indexOf(furthest) ? stepId : furthest,
        );
    };

    return {
        isSequential: order === 'sequential',
        stepCount: stepIds.length,
        openStepId,
        stepNumber: (stepId: string) => indexOf(stepId) + 1,
        isStepCompleted: (stepId: string) => indexOf(stepId) < furthestIndex,
        isStepLocked: (stepId: string) => indexOf(stepId) > furthestIndex,
        canGoBackFrom: (stepId: string) =>
            !hasReachedReview && indexOf(stepId) > 0,
        openStep,
        toggleStep: (stepId: string) => {
            setOpenStepId((open) => (open === stepId ? undefined : stepId));
        },
        continueFrom: (stepId: string) => {
            openStep(
                hasReachedReview
                    ? REVIEW_STEP_ID
                    : stepIds[indexOf(stepId) + 1],
            );
        },
        goBackFrom: (stepId: string) => {
            openStep(stepIds[indexOf(stepId) - 1]);
        },
    };
};

export type IntegrationSteps = ReturnType<typeof useIntegrationSteps>;
