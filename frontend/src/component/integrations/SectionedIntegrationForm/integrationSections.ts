import type {
    AddonParameterSchema,
    AddonSchema,
    AddonTypeSchema,
    AddonTypeSchemaSectionsItem,
} from 'openapi';

export type IntegrationFormValues = Omit<AddonSchema, 'id'>;

export type IntegrationField =
    | { kind: 'events'; options: string[] }
    | { kind: 'projects' }
    | { kind: 'environments' }
    | { kind: 'parameter'; definition: AddonParameterSchema };

export interface IIntegrationSection
    extends Omit<AddonTypeSchemaSectionsItem, 'fields'> {
    fields: IntegrationField[];
}

export const REVIEW_STEP_ID = 'review';

const toField = (
    name: string,
    provider: AddonTypeSchema,
    projectId?: string,
): IntegrationField | undefined => {
    switch (name) {
        case 'events':
            return { kind: 'events', options: provider.events ?? [] };
        case 'environments':
            return { kind: 'environments' };
        case 'projects':
            return projectId ? undefined : { kind: 'projects' };
        default: {
            const definition = provider.parameters?.find(
                (parameter) => parameter.name === name,
            );
            return definition ? { kind: 'parameter', definition } : undefined;
        }
    }
};

export const visibleSections = (
    provider: AddonTypeSchema,
    projectId?: string,
): IIntegrationSection[] =>
    (provider.sections ?? []).map(({ fields, ...section }) => ({
        ...section,
        fields: fields.flatMap((name) => {
            const field = toField(name, provider, projectId);
            return field ? [field] : [];
        }),
    }));

export const fieldName = (field: IntegrationField): string =>
    field.kind === 'parameter' ? field.definition.name : field.kind;
