import { describe, expect, test } from 'vitest';
import {
    filterRoutesByPlanData,
    type PlanData,
} from './filterRoutesByPlanData.js';

const planData = (overrides: Partial<PlanData> = {}): PlanData => ({
    plan: 'oss',
    billing: false,
    includePlanLocked: false,
    ...overrides,
});

describe('filterRoutesByPlanData - open souce routes', () => {
    test('open source - should show menu item if mode paid plan mode is not defined', () => {
        expect(filterRoutesByPlanData({}, planData())).toBe(true);
    });

    test('open source - should not show menu item from paid plans', () => {
        const state = planData();

        expect(filterRoutesByPlanData({ mode: ['pro'] }, state)).toBe(false);
        expect(filterRoutesByPlanData({ mode: ['enterprise'] }, state)).toBe(
            false,
        );
        expect(
            filterRoutesByPlanData({ mode: ['pro', 'enterprise'] }, state),
        ).toBe(false);
        expect(filterRoutesByPlanData({ billing: true }, state)).toBe(false);
    });

    test('pro - should show menu item for pro customers', () => {
        const state = planData({ plan: 'pro' });

        expect(filterRoutesByPlanData({ mode: ['pro'] }, state)).toBe(true);
        expect(
            filterRoutesByPlanData({ mode: ['pro', 'enterprise'] }, state),
        ).toBe(true);
        // This is to show enterprise badge in pro mode
        expect(filterRoutesByPlanData({ mode: ['enterprise'] }, state)).toBe(
            true,
        );
    });

    test('enterprise - should show menu item if mode enterprise is defined or mode is undefined', () => {
        const state = planData({ plan: 'enterprise' });

        expect(filterRoutesByPlanData({ mode: ['enterprise'] }, state)).toBe(
            true,
        );
        expect(
            filterRoutesByPlanData({ mode: ['pro', 'enterprise'] }, state),
        ).toBe(true);
        expect(filterRoutesByPlanData({ mode: ['pro'] }, state)).toBe(false);
    });

    test('billing - should show menu item if billing is defined', () => {
        expect(
            filterRoutesByPlanData(
                { mode: ['pro'], billing: true },
                planData({ plan: 'pro', billing: true }),
            ),
        ).toBe(true);
        expect(
            filterRoutesByPlanData(
                { mode: ['enterprise'], billing: true },
                planData({ plan: 'enterprise', billing: true }),
            ),
        ).toBe(true);
        expect(
            filterRoutesByPlanData(
                { mode: ['pro', 'enterprise'], billing: true },
                planData({ plan: 'pro', billing: true }),
            ),
        ).toBe(true);
        expect(
            filterRoutesByPlanData(
                { mode: ['pro'], billing: true },
                planData({ billing: true }),
            ),
        ).toBe(false);
    });
});

describe('filterRoutesByPlanData - unknown plan', () => {
    test('hides paid menu items until the plan is known', () => {
        const state = planData({ plan: 'unknown', includePlanLocked: true });

        expect(filterRoutesByPlanData({}, state)).toBe(true);
        expect(filterRoutesByPlanData({ mode: ['pro'] }, state)).toBe(false);
        expect(
            filterRoutesByPlanData(
                { mode: ['enterprise'], includeWhenPlanLocked: true },
                state,
            ),
        ).toBe(false);
    });
});

describe('filterRoutesByPlanData - plan-locked items', () => {
    const oss = planData({ includePlanLocked: true });

    test('shows Enterprise-only menu items that offer an upgrade', () => {
        expect(
            filterRoutesByPlanData(
                { mode: ['enterprise'], includeWhenPlanLocked: true },
                oss,
            ),
        ).toBe(true);
    });

    test('keeps hiding paid menu items that do not offer an upgrade', () => {
        expect(filterRoutesByPlanData({ mode: ['enterprise'] }, oss)).toBe(
            false,
        );
        expect(
            filterRoutesByPlanData({ mode: ['pro', 'enterprise'] }, oss),
        ).toBe(false);
    });

    test('keeps hiding billing menu items without billing', () => {
        expect(
            filterRoutesByPlanData(
                {
                    mode: ['enterprise'],
                    includeWhenPlanLocked: true,
                    billing: true,
                },
                oss,
            ),
        ).toBe(false);
    });
});
