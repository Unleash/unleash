import {
    FEATURE_FAVORITED,
    FEATURE_UNFAVORITED,
    FEATURE_LINK_ADDED,
    FEATURE_LINK_UPDATED,
    FEATURE_LINK_REMOVED,
    FEATURE_PAYLOAD_SCHEMA_UPDATED,
    FEATURE_PAYLOAD_SCHEMA_DELETED,
    FEATURE_POTENTIALLY_STALE_ON,
    FEATURE_COMPLETED,
    FEATURE_UNCOMPLETED,
    FEATURE_STALE_ON,
    FEATURE_STALE_OFF,
    IMPACT_METRIC_CREATED,
    IMPACT_METRIC_UPDATED,
    IMPACT_METRIC_DELETED,
    FEATURE_IMPORT,
    FEATURES_IMPORTED,
    SEGMENT_UPDATED,
    type IEvent,
} from '../../events/index.js';

export const excludedFeatureEvents: string[] = [
    FEATURE_FAVORITED,
    FEATURE_UNFAVORITED,
    FEATURE_LINK_ADDED,
    FEATURE_LINK_UPDATED,
    FEATURE_LINK_REMOVED,
    FEATURE_PAYLOAD_SCHEMA_UPDATED,
    FEATURE_PAYLOAD_SCHEMA_DELETED,
    FEATURE_POTENTIALLY_STALE_ON,
    FEATURE_COMPLETED,
    FEATURE_UNCOMPLETED,
    FEATURE_STALE_ON,
    FEATURE_STALE_OFF,
    IMPACT_METRIC_CREATED,
    IMPACT_METRIC_UPDATED,
    IMPACT_METRIC_DELETED,
];
export const changeEventPrefix = 'change-';
const revisionEvents: string[] = [
    SEGMENT_UPDATED,
    FEATURE_IMPORT,
    FEATURES_IMPORTED,
];

export function affectsClientConfiguration({
    type,
    featureName,
}: Pick<IEvent, 'type' | 'featureName'>): boolean {
    return (
        revisionEvents.includes(type) ||
        (featureName != null &&
            !excludedFeatureEvents.includes(type) &&
            !type.startsWith(changeEventPrefix))
    );
}
