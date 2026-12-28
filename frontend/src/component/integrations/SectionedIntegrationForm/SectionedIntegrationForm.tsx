import type { FormEventHandler, ReactNode } from 'react';
import { styled } from '@mui/material';
import type { AddonTypeSchema } from 'openapi';
import FormTemplate, {
    type FormTemplateLayout,
} from 'component/common/FormTemplate/FormTemplate';
import useProjects from 'hooks/api/getters/useProjects/useProjects';
import { IntegrationReview } from './IntegrationReview.tsx';
import { IntegrationStep } from './IntegrationStep.tsx';
import { IntegrationStepCard } from './IntegrationStepCard.tsx';
import {
    type IIntegrationSection,
    REVIEW_STEP_ID,
    summarizeSection,
} from './integrationSections.ts';
import type { IntegrationFormState } from './useIntegrationForm.ts';
import type { IntegrationSteps } from './useIntegrationSteps.ts';

const StyledHeader = styled('div')(({ theme }) => ({
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: theme.spacing(2),
    marginBottom: theme.spacing(3),
}));

const StyledTitle = styled('h1')(({ theme }) => ({
    ...theme.typography.h1,
    margin: 0,
}));

const StyledSteps = styled('form')(({ theme }) => ({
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
    formId: string;
    provider: AddonTypeSchema;
    sections: IIntegrationSection[];
    form: IntegrationFormState;
    steps: IntegrationSteps;
    title: string;
    reviewTitle: string;
    headerAction?: ReactNode;
    formatApiCode: () => string;
    layout?: FormTemplateLayout;
    onSubmit: (formElement: HTMLFormElement) => void;
    actions: ReactNode;
}

export const SectionedIntegrationForm = ({
    formId,
    provider,
    sections,
    form,
    steps,
    title,
    reviewTitle,
    headerAction,
    formatApiCode,
    layout,
    onSubmit,
    actions,
}: ISectionedIntegrationFormProps) => {
    const { projects } = useProjects();
    const projectNames = new Map(projects.map(({ id, name }) => [id, name]));
    const summarizedSections = sections.map((section) => ({
        section,
        summary: summarizeSection({
            section,
            values: form.values,
            projectNames,
        }),
    }));
    const reviewRows = summarizedSections.map(({ section, summary }) => ({
        id: section.id,
        title: section.title,
        summary,
    }));

    const submit: FormEventHandler<HTMLFormElement> = (event) => {
        event.preventDefault();
        onSubmit(event.currentTarget);
    };

    return (
        <FormTemplate
            layout={layout}
            description={provider.description}
            documentationLink={provider.documentationUrl}
            documentationLinkLabel={`${provider.displayName} documentation`}
            formatApiCode={formatApiCode}
            footer={<StyledActions>{actions}</StyledActions>}
        >
            <StyledHeader>
                <StyledTitle>{title}</StyledTitle>
                {headerAction}
            </StyledHeader>
            <StyledSteps id={formId} onSubmit={submit} noValidate>
                {summarizedSections.map(({ section, summary }) => (
                    <IntegrationStep
                        key={section.id}
                        section={section}
                        form={form}
                        steps={steps}
                        summary={summary}
                    />
                ))}
                <IntegrationStepCard
                    stepId={REVIEW_STEP_ID}
                    title={reviewTitle}
                    steps={steps}
                >
                    <IntegrationReview
                        rows={reviewRows}
                        onEdit={steps.openStep}
                        description={form.values.description ?? ''}
                        onDescriptionChange={form.setDescription}
                        isEnabled={form.values.enabled}
                        onToggleEnabled={form.toggleEnabled}
                    />
                </IntegrationStepCard>
            </StyledSteps>
        </FormTemplate>
    );
};
