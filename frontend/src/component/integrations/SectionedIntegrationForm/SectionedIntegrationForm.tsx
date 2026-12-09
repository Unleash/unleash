import type { ReactNode } from 'react';
import { styled } from '@mui/material';
import type { AddonTypeSchema } from 'openapi';
import FormTemplate, {
    type FormTemplateLayout,
} from 'component/common/FormTemplate/FormTemplate';
import { IntegrationStep } from './IntegrationStep.tsx';
import type { IIntegrationSection } from './integrationSections.ts';
import type { IntegrationFormState } from './useIntegrationForm.ts';
import type { IntegrationSteps } from './useIntegrationSteps.ts';

const StyledTitle = styled('h1')(({ theme }) => ({
    ...theme.typography.h1,
    margin: theme.spacing(0, 0, 3),
}));

const StyledSteps = styled('div')(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(2),
}));

const StyledActions = styled('div')(({ theme }) => ({
    display: 'flex',
    justifyContent: 'flex-end',
    gap: theme.spacing(2),
}));

interface ISectionedIntegrationFormProps {
    provider: AddonTypeSchema;
    sections: IIntegrationSection[];
    form: IntegrationFormState;
    steps: IntegrationSteps;
    title: string;
    layout?: FormTemplateLayout;
    actions: ReactNode;
}

export const SectionedIntegrationForm = ({
    provider,
    sections,
    form,
    steps,
    title,
    layout,
    actions,
}: ISectionedIntegrationFormProps) => (
    <FormTemplate
        layout={layout}
        description={provider.description}
        documentationLink={provider.documentationUrl}
        documentationLinkLabel={`${provider.displayName} documentation`}
        footer={<StyledActions>{actions}</StyledActions>}
    >
        <StyledTitle>{title}</StyledTitle>
        <StyledSteps>
            {sections.map((section) => (
                <IntegrationStep
                    key={section.id}
                    section={section}
                    form={form}
                    steps={steps}
                />
            ))}
        </StyledSteps>
    </FormTemplate>
);
