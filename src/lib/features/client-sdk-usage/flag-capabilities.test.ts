import type { FeatureConfigurationClient } from '../feature-toggle/types/feature-toggle-strategies-store-type.js';
import type { IClientSegment, IConstraint } from '../../types/model.js';
import { ALL_OPERATORS } from '../../util/constants.js';
import clientSpec from '@unleash/client-specification/capabilities.json' with {
    type: 'json',
};
import {
    CAPABILITIES_NOT_IN_FLAG_CONFIGURATION,
    detectFlagCapabilities,
    FLAG_CAPABILITIES,
} from './flag-capabilities.js';

const flag = (
    overrides: Partial<FeatureConfigurationClient> = {},
): FeatureConfigurationClient => ({
    name: 'flag',
    enabled: true,
    project: 'default',
    strategies: [{ name: 'default', constraints: [] }],
    variants: [],
    ...overrides,
});

const constraint = (operator: string): IConstraint => ({
    contextName: 'userId',
    operator: operator as IConstraint['operator'],
    values: ['1'],
});

const withConstraints = (...constraints: IConstraint[]) =>
    flag({ strategies: [{ name: 'default', constraints }] });

const OPERATORS_EVERY_SDK_SUPPORTS: string[] = [
    'IN',
    'NOT_IN',
    'STR_ENDS_WITH',
    'STR_STARTS_WITH',
    'STR_CONTAINS',
    'NUM_EQ',
    'NUM_GT',
    'NUM_GTE',
    'NUM_LT',
    'NUM_LTE',
    'DATE_AFTER',
    'DATE_BEFORE',
];

test('a flag with only a default strategy needs nothing', () => {
    expect(detectFlagCapabilities(flag(), [])).toEqual([]);
});

test.each([
    ['SEMVER_EQ', 'semverOperators'],
    ['SEMVER_GT', 'semverOperators'],
    ['SEMVER_GTE', 'semverOperators'],
    ['SEMVER_LT', 'semverOperators'],
    ['SEMVER_LTE', 'semverOperators'],
    ['REGEX', 'regexOperator'],
    ['IN_CIDR', 'cidrOperator'],
])('operator %s needs %s', (operator, capability) => {
    expect(
        detectFlagCapabilities(withConstraints(constraint(operator)), []),
    ).toEqual([capability]);
});

test('operators every SDK supports need nothing', () => {
    expect(
        detectFlagCapabilities(
            withConstraints(...OPERATORS_EVERY_SDK_SUPPORTS.map(constraint)),
            [],
        ),
    ).toEqual([]);
});

test('every operator needs a capability or is known to be supported by every SDK', () => {
    const unmapped = ALL_OPERATORS.filter(
        (operator) =>
            detectFlagCapabilities(withConstraints(constraint(operator)), [])
                .length === 0 &&
            !OPERATORS_EVERY_SDK_SUPPORTS.includes(operator),
    );
    expect(unmapped).toEqual([]);
});

test('segments, and the constraints of the segments the flag uses', () => {
    const segments: IClientSegment[] = [
        { id: 1, name: 'office', constraints: [constraint('IN_CIDR')] },
        { id: 2, name: 'unused', constraints: [constraint('REGEX')] },
    ];
    const used = flag({ strategies: [{ name: 'default', segments: [1] }] });

    expect(detectFlagCapabilities(used, segments).sort()).toEqual([
        'cidrOperator',
        'segments',
    ]);
});

test('strategy variants', () => {
    const withVariants = flag({
        strategies: [
            {
                name: 'default',
                variants: [
                    {
                        name: 'blue',
                        weight: 1000,
                        weightType: 'variable',
                        stickiness: 'default',
                    },
                ],
            },
        ],
    });
    expect(detectFlagCapabilities(withVariants, [])).toEqual([
        'strategyVariants',
    ]);
});

test('dependencies', () => {
    expect(
        detectFlagCapabilities(
            flag({ dependencies: [{ feature: 'parent' }] }),
            [],
        ),
    ).toEqual(['dependentFeatures']);
});

test('empty lists need nothing', () => {
    const empty = flag({
        dependencies: [],
        strategies: [{ name: 'default', segments: [], variants: [] }],
    });
    expect(detectFlagCapabilities(empty, [])).toEqual([]);
});

test('every capability detected is in the manifest', () => {
    const inManifest = clientSpec.capabilities.map(
        (capability) => capability.name,
    );
    for (const name of FLAG_CAPABILITIES) {
        expect(inManifest).toContain(name);
    }
});

test('every capability in the manifest is detected or known not to be part of a flag', () => {
    const accountedFor: string[] = [
        ...FLAG_CAPABILITIES,
        ...CAPABILITIES_NOT_IN_FLAG_CONFIGURATION,
    ];
    for (const { name } of clientSpec.capabilities) {
        expect(accountedFor).toContain(name);
    }
});
