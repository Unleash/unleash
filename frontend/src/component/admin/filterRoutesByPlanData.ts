import type { INavigationMenuItem } from 'interfaces/route';

export type Plan = 'unknown' | 'oss' | 'pro' | 'enterprise';

export type PlanData = {
    plan: Plan;
    billing: boolean;
    includePlanLocked: boolean;
};

export const filterRoutesByPlanData = (
    menu: INavigationMenuItem['menu'],
    { plan, billing, includePlanLocked }: PlanData,
): boolean => {
    const mode = menu?.mode;
    if (menu?.billing && !billing) return false;

    if (!mode || mode.length === 0) {
        return true;
    }

    switch (plan) {
        case 'unknown':
            return false;
        case 'oss':
            return Boolean(includePlanLocked && menu?.includeWhenPlanLocked);
        case 'pro':
            // Pro lists Enterprise-only items too, to show the Enterprise badge.
            return true;
        case 'enterprise':
            return mode.includes('enterprise');
    }
};
