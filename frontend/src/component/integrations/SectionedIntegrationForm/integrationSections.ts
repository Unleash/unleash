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
export const ALL_PROJECTS_LABEL = 'All projects';
export const ALL_ENVIRONMENTS_LABEL = 'All environments';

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

const parameterSummary = (
    definition: AddonParameterSchema,
    parameters: AddonSchema['parameters'],
): string | undefined => {
    const value = parameters[definition.name];
    if (typeof value !== 'string' || value === '') return undefined;
    return definition.sensitive || definition.type === 'textfield'
        ? `${definition.displayName} set`
        : value;
};

const namesSummary = (names: string[], allLabel: string): string =>
    names.length > 0 ? names.join(', ') : allLabel;

const fieldSummary = (
    field: IntegrationField,
    values: IntegrationFormValues,
    projectNames: Map<string, string>,
): string | undefined => {
    switch (field.kind) {
        case 'events':
            return `${values.events.length} ${values.events.length === 1 ? 'event' : 'events'}`;
        case 'projects':
            return namesSummary(
                (values.projects ?? []).map((id) => projectNames.get(id) ?? id),
                ALL_PROJECTS_LABEL,
            );
        case 'environments':
            return namesSummary(
                values.environments ?? [],
                ALL_ENVIRONMENTS_LABEL,
            );
        case 'parameter':
            return parameterSummary(field.definition, values.parameters);
        default: {
            const exhaustiveCheck: never = field;
            return exhaustiveCheck;
        }
    }
};

interface ISummarizeSectionOptions {
    section: IIntegrationSection;
    values: IntegrationFormValues;
    projectNames: Map<string, string>;
}

export const summarizeSection = ({
    section,
    values,
    projectNames,
}: ISummarizeSectionOptions): string =>
    section.fields
        .flatMap((field) => fieldSummary(field, values, projectNames) ?? [])
        .join(' · ') || 'None';
