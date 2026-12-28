import type { FeatureConfigurationClient } from '../feature-toggle/types/feature-toggle-strategies-store-type.js';
import type {
    IClientSegment,
    IConstraint,
    Operator,
} from '../../types/model.js';

export const FLAG_CAPABILITIES = [
    'semverOperators',
    'segments',
    'strategyVariants',
    'dependentFeatures',
    'regexOperator',
    'cidrOperator',
] as const;

export const CAPABILITIES_NOT_IN_FLAG_CONFIGURATION = ['deltaApi'] as const;

export type FlagCapability = (typeof FLAG_CAPABILITIES)[number];

const OPERATOR_CAPABILITIES: Partial<Record<Operator, FlagCapability>> = {
    SEMVER_EQ: 'semverOperators',
    SEMVER_GT: 'semverOperators',
    SEMVER_GTE: 'semverOperators',
    SEMVER_LT: 'semverOperators',
    SEMVER_LTE: 'semverOperators',
    REGEX: 'regexOperator',
    IN_CIDR: 'cidrOperator',
};

const hasItems = (list?: unknown[] | null) => Boolean(list?.length);

export const detectFlagCapabilities = (
    flag: FeatureConfigurationClient,
    segments: IClientSegment[],
): FlagCapability[] => {
    const found = new Set<FlagCapability>();
    const constraints: IConstraint[] = [];
    const segmentsById = new Map(
        segments.map((segment) => [segment.id, segment]),
    );

    for (const strategy of flag.strategies) {
        constraints.push(...(strategy.constraints ?? []));
        if (hasItems(strategy.variants)) found.add('strategyVariants');
        if (hasItems(strategy.segments)) found.add('segments');
        for (const segmentId of strategy.segments ?? []) {
            constraints.push(
                ...(segmentsById.get(segmentId)?.constraints ?? []),
            );
        }
    }
    if (hasItems(flag.dependencies)) found.add('dependentFeatures');
    for (const { operator } of constraints) {
        const capability = OPERATOR_CAPABILITIES[operator];
        if (capability) found.add(capability);
    }
    return [...found];
};
