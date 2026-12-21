import { type KeyboardEvent, useRef } from 'react';
import { flushSync } from 'react-dom';
import { Button, formHelperTextClasses, styled } from '@mui/material';
import { focusFirstInvalidField } from './focusFirstInvalidField.ts';
import { IntegrationFormField } from './IntegrationFormField.tsx';
import { IntegrationStepCard } from './IntegrationStepCard.tsx';
import { fieldName, type IIntegrationSection } from './integrationSections.ts';
import type { IntegrationFormState } from './useIntegrationForm.ts';
import type { IntegrationSteps } from './useIntegrationSteps.ts';

const StyledFields = styled('div')(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(3),
    [`& .${formHelperTextClasses.root}`]: {
        marginTop: theme.spacing(1),
    },
}));

const StyledActions = styled('div')(({ theme }) => ({
    display: 'flex',
    justifyContent: 'flex-end',
    gap: theme.spacing(2),
}));

interface IIntegrationStepProps {
    section: IIntegrationSection;
    form: IntegrationFormState;
    steps: IntegrationSteps;
    summary: string;
}

export const IntegrationStep = ({
    section,
    form,
    steps,
    summary,
}: IIntegrationStepProps) => {
    const fields = useRef<HTMLDivElement>(null);

    const continueStep = () => {
        const invalidSection = flushSync(() => form.validate([section]));
        if (invalidSection) {
            focusFirstInvalidField(fields.current);
        } else {
            steps.continueFrom(section.id);
        }
    };

    const continueOnEnter = (event: KeyboardEvent<HTMLDivElement>) => {
        if (
            event.key !== 'Enter' ||
            event.defaultPrevented ||
            !(event.target instanceof HTMLInputElement)
        ) {
            return;
        }
        event.preventDefault();
        continueStep();
    };

    return (
        <IntegrationStepCard
            stepId={section.id}
            title={section.title}
            steps={steps}
            summary={summary}
        >
            <StyledFields ref={fields} onKeyDown={continueOnEnter}>
                {section.fields.map((field) => (
                    <IntegrationFormField
                        key={fieldName(field)}
                        field={field}
                        form={form}
                    />
                ))}
                <StyledActions>
                    {steps.canGoBackFrom(section.id) ? (
                        <Button
                            type='button'
                            onClick={() => steps.goBackFrom(section.id)}
                        >
                            Back
                        </Button>
                    ) : null}
                    <Button
                        type='button'
                        variant='contained'
                        onClick={continueStep}
                    >
                        Continue
                    </Button>
                </StyledActions>
            </StyledFields>
        </IntegrationStepCard>
    );
};
