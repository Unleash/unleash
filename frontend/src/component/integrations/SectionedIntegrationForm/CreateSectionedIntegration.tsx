import { useId, useRef } from 'react';
import { flushSync } from 'react-dom';
import { Button } from '@mui/material';
import { useNavigate } from 'react-router';
import type { AddonSchema, AddonTypeSchema } from 'openapi';
import { CreateButton } from 'component/common/CreateButton/CreateButton';
import type { FormTemplateLayout } from 'component/common/FormTemplate/FormTemplate';
import { CREATE_ADDON } from 'component/providers/AccessProvider/permissions';
import { UPDATE_PROJECT_ADDON } from '@server/types/permissions.ts';
import { GO_BACK } from 'constants/navigate';
import useAddonsApi from 'hooks/api/actions/useAddonsApi/useAddonsApi';
import useUiConfig from 'hooks/api/getters/useUiConfig/useUiConfig';
import { useOptionalPathParam } from 'hooks/useOptionalPathParam';
import useToast from 'hooks/useToast';
import { formatUnknownError } from 'utils/formatUnknownError';
import {
    formatIntegrationApiPath,
    formatIntegrationListPath,
} from '../integrationPaths.ts';
import { focusFirstInvalidField } from './focusFirstInvalidField.ts';
import { visibleSections } from './integrationSections.ts';
import { SectionedIntegrationForm } from './SectionedIntegrationForm.tsx';
import { useIntegrationForm } from './useIntegrationForm.ts';
import { useIntegrationSteps } from './useIntegrationSteps.ts';

interface ICreateSectionedIntegrationProps {
    provider: AddonTypeSchema;
    addon: Omit<AddonSchema, 'id'>;
    onSaved: () => void;
    layout?: FormTemplateLayout;
}

export const CreateSectionedIntegration = ({
    provider,
    addon,
    onSaved,
    layout,
}: ICreateSectionedIntegrationProps) => {
    const projectId = useOptionalPathParam('projectId');
    const navigate = useNavigate();
    const { uiConfig } = useUiConfig();
    const { createAddon, loading: isSaving } = useAddonsApi();
    const { setToastData, setToastApiError } = useToast();
    const formId = useId();
    const formElement = useRef<HTMLFormElement>(null);
    const form = useIntegrationForm(addon);
    const sections = visibleSections(provider, projectId);
    const steps = useIntegrationSteps(sections);

    const createIntegration = async () => {
        const invalidSection = flushSync(() => {
            const section = form.validate(sections);
            if (section) {
                steps.openStep(section.id);
            }
            return section;
        });
        if (invalidSection) {
            focusFirstInvalidField(formElement.current);
            return;
        }

        try {
            await createAddon(form.values);
            onSaved();
            navigate(formatIntegrationListPath(projectId));
            setToastData({ type: 'success', text: 'Integration created' });
        } catch (error) {
            setToastApiError(formatUnknownError(error));
        }
    };

    const formatApiCode = () =>
        `curl --location --request POST '${uiConfig.unleashUrl}/${formatIntegrationApiPath(projectId)}' \\
        --header 'Authorization: INSERT_API_KEY' \\
        --header 'Content-Type: application/json' \\
        --data-raw '${JSON.stringify(form.values, undefined, 2)}'`;

    return (
        <SectionedIntegrationForm
            formId={formId}
            formRef={formElement}
            provider={provider}
            sections={sections}
            form={form}
            steps={steps}
            title={`Create ${provider.displayName} integration`}
            reviewTitle='Review and create'
            formatApiCode={formatApiCode}
            layout={layout}
            onSubmit={createIntegration}
            actions={
                <>
                    <Button type='button' onClick={() => navigate(GO_BACK)}>
                        Cancel
                    </Button>
                    <CreateButton
                        name='integration'
                        form={formId}
                        permission={[CREATE_ADDON, UPDATE_PROJECT_ADDON]}
                        projectId={projectId}
                        disabled={isSaving}
                    />
                </>
            }
        />
    );
};
