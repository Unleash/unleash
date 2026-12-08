import { expect, test } from 'vitest';
import type { IFeatureToggle } from 'interfaces/featureToggle';
import type {
    IConstraint,
    IFeatureStrategy,
    StrategyFormState,
} from 'interfaces/strategy';
import { constraintId } from 'constants/constraintId';
import {
    createStrategyPayload,
    hasStrategyPayloadChanged,
    strategyComparisonModerator,
} from './featureStrategy.utils';

const strategy = (id: string, rollout = '50'): IFeatureStrategy => ({
    id,
    name: 'flexibleRollout',
    constraints: [],
    parameters: { rollout },
});

const feature = ({
    strategies = [strategy('strategy')],
    milestoneStrategies = [] as IFeatureStrategy[],
    lastSeenAt = '2026-10-19T10:00:00.000Z',
}): IFeatureToggle =>
    ({
        name: 'flag',
        lastSeenAt,
        environments: [
            {
                name: 'development',
                strategies,
                releasePlans: [
                    {
                        milestones: [{ strategies: milestoneStrategies }],
                    },
                ],
            },
            { name: 'production', strategies: [strategy('other')] },
        ],
    }) as unknown as IFeatureToggle;

test('the staleness comparison only sees the strategy being edited, including milestone strategies', () => {
    const editingStrategy = strategyComparisonModerator(
        'development',
        'strategy',
    );
    const editingMilestone = strategyComparisonModerator(
        'development',
        'milestone-strategy',
    );

    const before = feature({
        milestoneStrategies: [strategy('milestone-strategy')],
    });
    const flagLevelChange = feature({
        milestoneStrategies: [strategy('milestone-strategy')],
        lastSeenAt: '2026-10-19T10:00:05.000Z',
    });
    const strategyChanged = feature({
        strategies: [strategy('strategy', '75')],
        milestoneStrategies: [strategy('milestone-strategy')],
    });
    const milestoneChanged = feature({
        milestoneStrategies: [strategy('milestone-strategy', '75')],
    });

    expect(editingStrategy(flagLevelChange)).toEqual(editingStrategy(before));

    expect(editingStrategy(strategyChanged)).not.toEqual(
        editingStrategy(before),
    );
    expect(editingMilestone(milestoneChanged)).not.toEqual(
        editingMilestone(before),
    );
    expect(editingStrategy(milestoneChanged)).toEqual(editingStrategy(before));
});

const rollout = (
    overrides: Partial<StrategyFormState> = {},
): StrategyFormState => ({
    name: 'flexibleRollout',
    parameters: { rollout: '50', stickiness: 'default', groupId: 'flag' },
    ...overrides,
});

test('an edited parameter changes the strategy payload until it is reverted', () => {
    const initial = rollout();

    expect(
        hasStrategyPayloadChanged(
            initial,
            createStrategyPayload(
                rollout({
                    parameters: {
                        rollout: '75',
                        stickiness: 'default',
                        groupId: 'flag',
                    },
                }),
            ),
        ),
    ).toBe(true);
    expect(
        hasStrategyPayloadChanged(initial, createStrategyPayload(rollout())),
    ).toBe(false);
});

test('constraint ids and field order do not count as strategy payload changes', () => {
    const saved: IConstraint = {
        contextName: 'userId',
        operator: 'IN',
        values: ['a'],
        inverted: false,
    };
    const inForm = {
        inverted: false,
        values: ['a'],
        operator: 'IN',
        contextName: 'userId',
        [constraintId]: 'form-generated-id',
    } as IConstraint;

    expect(
        hasStrategyPayloadChanged(
            rollout({ constraints: [saved] }),
            createStrategyPayload(rollout({ constraints: [inForm] })),
        ),
    ).toBe(false);
});

test('edited variants are changes, their stickiness following the strategy and an unset payload are not', () => {
    const variant = {
        name: 'blue',
        weight: 1000,
        weightType: 'variable' as const,
        stickiness: 'default',
    };

    expect(
        hasStrategyPayloadChanged(
            rollout({ variants: [{ ...variant, stickiness: 'userId' }] }),
            createStrategyPayload(rollout({ variants: [variant] })),
        ),
    ).toBe(false);
    expect(
        hasStrategyPayloadChanged(
            rollout({ variants: [variant] }),
            createStrategyPayload(
                rollout({ variants: [{ ...variant, payload: undefined }] }),
            ),
        ),
    ).toBe(false);
    expect(
        hasStrategyPayloadChanged(
            rollout({ variants: [variant] }),
            createStrategyPayload(
                rollout({ variants: [{ ...variant, name: 'green' }] }),
            ),
        ),
    ).toBe(true);
});
