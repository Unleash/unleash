import type { Tracking } from 'utils/trackingEvents';

type ToggleNewNavigationSource = 'opt-in-popup' | 'switch-back-popup' | 'menu';

export const toggleNewNavigationTracking = (
    source: ToggleNewNavigationSource,
): Tracking => ({
    event: 'navigation',
    type: 'toggle-new-navigation',
    props: { source },
});

export const viewNavigationTracking: Tracking = {
    event: 'navigation',
    type: 'view-navigation',
};
