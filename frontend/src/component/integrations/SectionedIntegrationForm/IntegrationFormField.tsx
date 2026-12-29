import type { AddonParameterSchema } from 'openapi';
import { InlineMarkdown } from 'component/common/Markdown/Markdown';
import { useEnvironments } from 'hooks/api/getters/useEnvironments/useEnvironments';
import useProjects from 'hooks/api/getters/useProjects/useProjects';
import { IntegrationMultiSelector } from '../IntegrationFields/IntegrationMultiSelector/IntegrationMultiSelector.tsx';
import { IntegrationParameterTextField } from '../IntegrationFields/IntegrationParameterTextField.tsx';
import {
    ALL_ENVIRONMENTS_LABEL,
    ALL_PROJECTS_LABEL,
    type IntegrationField,
} from './integrationSections.ts';
import type { IntegrationFormState } from './useIntegrationForm.ts';
import { findUnsupportedEvents, toEventOptions } from './unsupportedEvents.ts';

interface IFieldProps {
    form: IntegrationFormState;
}

interface IEventsFieldProps extends IFieldProps {
    options: string[];
}

interface IParameterFieldProps extends IFieldProps {
    definition: AddonParameterSchema;
}

interface IIntegrationFormFieldProps extends IFieldProps {
    field: IntegrationField;
}

const EventsField = ({ form, options }: IEventsFieldProps) => {
    const unsupportedEvents = findUnsupportedEvents(
        options,
        form.values.events,
    );

    return (
        <IntegrationMultiSelector
            options={toEventOptions(options, unsupportedEvents)}
            selectedItems={form.values.events}
            onChange={form.setEvents}
            entityName='event'
            error={form.errors.events}
            description='Select which events you want your integration to be notified about.'
            required
        />
    );
};

const ProjectsField = ({ form }: IFieldProps) => {
    const { projects } = useProjects();
    const options = projects.map(({ id, name }) => ({
        value: id,
        label: name,
    }));

    return (
        <IntegrationMultiSelector
            options={options}
            selectedItems={form.values.projects ?? []}
            onChange={form.setProjects}
            entityName='project'
            allLabel={ALL_PROJECTS_LABEL}
            description='Select specific projects to only receive events from them.'
        />
    );
};

const EnvironmentsField = ({ form }: IFieldProps) => {
    const { environments } = useEnvironments();
    const options = environments.map(({ name }) => ({
        value: name,
        label: name,
    }));

    return (
        <IntegrationMultiSelector
            options={options}
            selectedItems={form.values.environments ?? []}
            onChange={form.setEnvironments}
            entityName='environment'
            allLabel={ALL_ENVIRONMENTS_LABEL}
            description='Select specific environments to only receive events from them. Global events that are not specific to an environment will still be received.'
        />
    );
};

const ParameterField = ({ definition, form }: IParameterFieldProps) => (
    <IntegrationParameterTextField
        definition={definition}
        config={form.values}
        parametersErrors={form.errors.parameters}
        setParameterValue={form.setParameterValue}
        description={
            definition.description ? (
                <span>
                    <InlineMarkdown>{definition.description}</InlineMarkdown>
                </span>
            ) : undefined
        }
    />
);

export const IntegrationFormField = ({
    field,
    form,
}: IIntegrationFormFieldProps) => {
    switch (field.kind) {
        case 'events':
            return <EventsField form={form} options={field.options} />;
        case 'projects':
            return <ProjectsField form={form} />;
        case 'environments':
            return <EnvironmentsField form={form} />;
        case 'parameter':
            return <ParameterField definition={field.definition} form={form} />;
        default: {
            const exhaustiveCheck: never = field;
            return exhaustiveCheck;
        }
    }
};
