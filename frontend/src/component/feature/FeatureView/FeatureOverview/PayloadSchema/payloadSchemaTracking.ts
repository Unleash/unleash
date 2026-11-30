import type { Tracking } from 'utils/trackingEvents';

export const createPayloadSchemaTracking: Tracking = {
    event: 'flag-payload-schema',
    type: 'create-payload-schema',
};

export const editPayloadSchemaTracking: Tracking = {
    event: 'flag-payload-schema',
    type: 'edit-payload-schema',
};

export const deletePayloadSchemaTracking: Tracking = {
    event: 'flag-payload-schema',
    type: 'delete-payload-schema',
};

export const selectPayloadSchemaSourceTracking: Tracking = {
    event: 'flag-payload-schema',
    type: 'select-payload-schema-source',
};

export const toggleVariantPayloadEditModeTracking: Tracking = {
    event: 'flag-payload-schema',
    type: 'toggle-variant-payload-edit-mode',
};
