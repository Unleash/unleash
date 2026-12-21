import { useState } from 'react';

export const useIntegrationSteps = (startStepId: string) => {
    const [openStepId, setOpenStepId] = useState<string | undefined>(
        startStepId,
    );

    return {
        openStepId,
        openStep: (stepId: string) => {
            setOpenStepId(stepId);
        },
        toggleStep: (stepId: string) => {
            setOpenStepId((open) => (open === stepId ? undefined : stepId));
        },
    };
};

export type IntegrationSteps = ReturnType<typeof useIntegrationSteps>;
