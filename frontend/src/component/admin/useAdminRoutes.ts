import useUiConfig from 'hooks/api/getters/useUiConfig/useUiConfig';
import { adminRoutes } from './adminRoutes.js';
import { filterRoutesByPlanData } from './filterRoutesByPlanData.js';
import { usePlanData } from './usePlanData.js';
import { filterByConfig, normalizeRoutePath } from 'component/common/util';
import { useUiFlagEvaluator } from 'hooks/useUiFlag';

export const useAdminRoutes = ({
    includePlanLocked = false,
}: {
    includePlanLocked?: boolean;
} = {}) => {
    const { uiConfig } = useUiConfig();
    const planData = usePlanData({ includePlanLocked });
    const evaluateFlag = useUiFlagEvaluator();
    const isCloud = Boolean(evaluateFlag('UNLEASH_CLOUD'));

    return adminRoutes
        .filter((route) => {
            if (route.deployment === 'cloud') return isCloud;
            if (route.deployment === 'self-hosted') return !isCloud;
            return true;
        })
        .filter(filterByConfig(uiConfig, evaluateFlag))
        .filter((route) => filterRoutesByPlanData(route?.menu, planData))
        .map(normalizeRoutePath);
};
