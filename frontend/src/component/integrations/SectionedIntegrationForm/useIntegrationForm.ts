import { type ChangeEventHandler, useState } from 'react';
import type { IntegrationFormValues } from './integrationSections.ts';

export const useIntegrationForm = (initialValues: IntegrationFormValues) => {
    const [values, setValues] = useState(initialValues);

    const setParameterValue =
        (name: string): ChangeEventHandler<HTMLInputElement> =>
        (event) => {
            const { value } = event.target;
            setValues((current) => ({
                ...current,
                parameters: { ...current.parameters, [name]: value },
            }));
        };

    const setEvents = (events: string[]) => {
        setValues((current) => ({ ...current, events }));
    };

    const setProjects = (projects: string[]) => {
        setValues((current) => ({ ...current, projects }));
    };

    const setEnvironments = (environments: string[]) => {
        setValues((current) => ({ ...current, environments }));
    };

    return {
        values,
        setParameterValue,
        setEvents,
        setProjects,
        setEnvironments,
    };
};

export type IntegrationFormState = ReturnType<typeof useIntegrationForm>;
