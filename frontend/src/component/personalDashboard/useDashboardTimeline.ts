import { useLocalStorageState } from 'hooks/useLocalStorageState';
import { useTracking } from 'hooks/useTracking';
import { toggleDashboardSectionTracking } from './personalDashboardTracking.ts';

type State = {
    expandTimeline: boolean;
};

const defaultState: State = {
    expandTimeline: false,
};

export const useDashboardTimeline = () => {
    const [state, setState] = useLocalStorageState<State>(
        'personal-dashboard:v1',
        defaultState,
    );
    const trackToggleSection = useTracking(toggleDashboardSectionTracking);
    const expandTimeline = state.expandTimeline ?? false;

    const toggleTimeline = () => {
        const expanded = !expandTimeline;
        setState({ expandTimeline: expanded });
        trackToggleSection('succeeded', {
            section: 'timeline',
            newState: expanded ? 'expanded' : 'collapsed',
        });
    };

    return { expandTimeline, toggleTimeline };
};
