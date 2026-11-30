import useUiConfig from 'hooks/api/getters/useUiConfig/useUiConfig';
import { useInstanceStatus } from 'hooks/api/getters/useInstanceStatus/useInstanceStatus';
import type { Plan, PlanData } from './filterRoutesByPlanData.js';

export const usePlanData = ({
    includePlanLocked = false,
}: {
    includePlanLocked?: boolean;
} = {}): PlanData => {
    const { loading, error, isPro, isEnterprise } = useUiConfig();
    const { isBilling } = useInstanceStatus();

    const getPlan = (): Plan => {
        if (loading || error) return 'unknown';
        if (isEnterprise()) return 'enterprise';
        if (isPro()) return 'pro';
        return 'oss';
    };

    return {
        plan: getPlan(),
        billing: isBilling,
        includePlanLocked,
    };
};
