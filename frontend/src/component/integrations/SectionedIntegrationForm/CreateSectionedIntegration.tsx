import { Button } from '@mui/material';
import { useNavigate } from 'react-router';
import type { AddonSchema, AddonTypeSchema } from 'openapi';
import type { FormTemplateLayout } from 'component/common/FormTemplate/FormTemplate';
import { GO_BACK } from 'constants/navigate';
import { useOptionalPathParam } from 'hooks/useOptionalPathParam';
import { visibleSections } from './integrationSections.ts';
import { SectionedIntegrationForm } from './SectionedIntegrationForm.tsx';
import { useIntegrationForm } from './useIntegrationForm.ts';
import { useIntegrationSteps } from './useIntegrationSteps.ts';

interface ICreateSectionedIntegrationProps {
    provider: AddonTypeSchema;
    addon: Omit<AddonSchema, 'id'>;
    layout?: FormTemplateLayout;
}

export const CreateSectionedIntegration = ({
    provider,
    addon,
    layout,
}: ICreateSectionedIntegrationProps) => {
    const projectId = useOptionalPathParam('projectId');
    const navigate = useNavigate();
    const form = useIntegrationForm(addon);
    const sections = visibleSections(provider, projectId);
    const steps = useIntegrationSteps(sections[0].id);

    return (
        <SectionedIntegrationForm
            provider={provider}
            sections={sections}
            form={form}
            steps={steps}
            title={`Create ${provider.displayName} integration`}
            layout={layout}
            actions={
                <Button type='button' onClick={() => navigate(GO_BACK)}>
                    Cancel
                </Button>
            }
        />
    );
};
