import { formHelperTextClasses, styled } from '@mui/material';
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

interface IIntegrationStepProps {
    section: IIntegrationSection;
    form: IntegrationFormState;
    steps: IntegrationSteps;
}

export const IntegrationStep = ({
    section,
    form,
    steps,
}: IIntegrationStepProps) => (
    <IntegrationStepCard
        stepId={section.id}
        title={section.title}
        steps={steps}
    >
        <StyledFields>
            {section.fields.map((field) => (
                <IntegrationFormField
                    key={fieldName(field)}
                    field={field}
                    form={form}
                />
            ))}
        </StyledFields>
    </IntegrationStepCard>
);
