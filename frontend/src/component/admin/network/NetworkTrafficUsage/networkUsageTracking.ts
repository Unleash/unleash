import type { Tracking } from 'utils/trackingEvents';

export const exportUsageByProjectTracking: Tracking = {
    event: 'network-usage',
    type: 'export-usage-by-project',
};
