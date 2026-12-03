import { useCallback } from 'react';
import { useLocalStorageState } from 'hooks/useLocalStorageState.ts';

// Only `tour` and `flag` have a reliable client-side completion event.
export interface FloatingOnboardingChecklistCompleted {
    tour?: boolean;
    flag?: boolean;
}

export interface FloatingOnboardingChecklistState {
    dismissed: boolean;
    minimized: boolean;
    completed: FloatingOnboardingChecklistCompleted;
}

const DEFAULT_STATE: FloatingOnboardingChecklistState = {
    dismissed: true,
    minimized: false,
    completed: {},
};

export const useFloatingOnboardingChecklistState = () => {
    const [storedState, setState] = useLocalStorageState<
        Partial<FloatingOnboardingChecklistState>
    >('floating-onboarding:v1', DEFAULT_STATE);

    const state = { ...DEFAULT_STATE, ...storedState };

    const update = useCallback(
        (patch: Partial<FloatingOnboardingChecklistState>) =>
            setState((prev) => ({ ...DEFAULT_STATE, ...prev, ...patch })),
        [setState],
    );

    const markCompleted = useCallback(
        (step: keyof FloatingOnboardingChecklistCompleted) =>
            setState((prev) => ({
                ...DEFAULT_STATE,
                ...prev,
                completed: { ...prev.completed, [step]: true },
            })),
        [setState],
    );

    return { state, update, markCompleted };
};
