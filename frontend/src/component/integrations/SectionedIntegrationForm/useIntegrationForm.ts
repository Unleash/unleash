import { type ChangeEventHandler, useState } from 'react';
import omit from 'lodash.omit';
import type { AddonParameterSchema } from 'openapi';
import { findSecretsToEnterAgain } from '../IntegrationFields/secretsToEnterAgain.ts';
import type {
    IIntegrationSection,
    IntegrationField,
    IntegrationFormValues,
} from './integrationSections.ts';
import {
    findUnsupportedEvents,
    unsupportedEventsError,
} from './unsupportedEvents.ts';

interface IIntegrationFormErrors {
    parameters: Record<string, string>;
    events?: string;
}

const NO_ERRORS: IIntegrationFormErrors = { parameters: {} };

const parameterDefinitions = (
    sections: IIntegrationSection[],
): AddonParameterSchema[] =>
    sections.flatMap(({ fields }) =>
        fields.flatMap((field) =>
            field.kind === 'parameter' ? [field.definition] : [],
        ),
    );

const eventsError = (
    offered: string[],
    selected: string[],
): string | undefined =>
    selected.length === 0
        ? 'You must listen to at least one event.'
        : unsupportedEventsError(findUnsupportedEvents(offered, selected));

interface IValidateFieldsOptions {
    fields: IntegrationField[];
    values: IntegrationFormValues;
    secretsToEnterAgain: AddonParameterSchema[];
}

const validateFields = ({
    fields,
    values,
    secretsToEnterAgain,
}: IValidateFieldsOptions): IIntegrationFormErrors => {
    const errors: IIntegrationFormErrors = { parameters: {} };

    for (const field of fields) {
        if (field.kind === 'events') {
            errors.events = eventsError(field.options, values.events);
        }
        if (
            field.kind === 'parameter' &&
            field.definition.required &&
            !values.parameters[field.definition.name]
        ) {
            errors.parameters[field.definition.name] =
                `${field.definition.displayName} is required.`;
        }
        if (
            field.kind === 'parameter' &&
            secretsToEnterAgain.includes(field.definition)
        ) {
            errors.parameters[field.definition.name] =
                'The saved value must be re-entered when the URL changes.';
        }
    }

    return errors;
};

const hasErrors = ({ parameters, events }: IIntegrationFormErrors): boolean =>
    Boolean(events) || Object.keys(parameters).length > 0;

export const useIntegrationForm = (initialValues: IntegrationFormValues) => {
    const [values, setValues] = useState(initialValues);
    const [errors, setErrors] = useState(NO_ERRORS);

    const setParameterValue =
        (name: string): ChangeEventHandler<HTMLInputElement> =>
        (event) => {
            const { value } = event.target;
            const filledValue = value.trim() === '' ? undefined : value;
            setValues((current) => ({
                ...current,
                parameters: { ...current.parameters, [name]: filledValue },
            }));
            setErrors((current) => ({
                ...current,
                parameters: omit(current.parameters, name),
            }));
        };

    const setEvents = (events: string[]) => {
        setValues((current) => ({ ...current, events }));
        setErrors((current) => ({ ...current, events: undefined }));
    };

    const setProjects = (projects: string[]) => {
        setValues((current) => ({ ...current, projects }));
    };

    const setEnvironments = (environments: string[]) => {
        setValues((current) => ({ ...current, environments }));
    };

    const setDescription = (description: string) => {
        setValues((current) => ({ ...current, description }));
    };

    const toggleEnabled = () => {
        setValues((current) => ({ ...current, enabled: !current.enabled }));
    };

    const validate = (
        sections: IIntegrationSection[],
    ): IIntegrationSection | undefined => {
        const secretsToEnterAgain = findSecretsToEnterAgain(
            parameterDefinitions(sections),
            initialValues.parameters,
            values.parameters,
        );
        for (const section of sections) {
            const sectionErrors = validateFields({
                fields: section.fields,
                values,
                secretsToEnterAgain,
            });
            if (hasErrors(sectionErrors)) {
                setErrors(sectionErrors);
                return section;
            }
        }
        setErrors(NO_ERRORS);
        return undefined;
    };

    return {
        values,
        errors,
        setParameterValue,
        setEvents,
        setProjects,
        setEnvironments,
        setDescription,
        toggleEnabled,
        validate,
    };
};

export type IntegrationFormState = ReturnType<typeof useIntegrationForm>;
