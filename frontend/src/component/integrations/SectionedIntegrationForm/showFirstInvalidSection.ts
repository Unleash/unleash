import { flushSync } from 'react-dom';
import { focusFirstInvalidField } from './focusFirstInvalidField.ts';
import type { IIntegrationSection } from './integrationSections.ts';
import type { IntegrationFormState } from './useIntegrationForm.ts';
import type { IntegrationSteps } from './useIntegrationSteps.ts';

interface IShowFirstInvalidSectionOptions {
    form: IntegrationFormState;
    steps: IntegrationSteps;
    sections: IIntegrationSection[];
    formElement: HTMLFormElement;
}

export const showFirstInvalidSection = ({
    form,
    steps,
    sections,
    formElement,
}: IShowFirstInvalidSectionOptions): boolean => {
    const invalidSection = flushSync(() => {
        const section = form.validate(sections);
        if (section) {
            steps.openStep(section.id);
        }
        return section;
    });
    if (invalidSection) {
        focusFirstInvalidField(formElement);
    }
    return Boolean(invalidSection);
};
