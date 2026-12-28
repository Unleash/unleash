import { useContext, useId, useState } from 'react';
import { Button, Link, styled } from '@mui/material';
import { useNavigate } from 'react-router';
import type { AddonSchema, AddonTypeSchema } from 'openapi';
import type { FormTemplateLayout } from 'component/common/FormTemplate/FormTemplate';
import { UpdateButton } from 'component/common/UpdateButton/UpdateButton';
import { UPDATE_ADDON } from 'component/providers/AccessProvider/permissions';
import { UPDATE_PROJECT_ADDON } from '@server/types/permissions.ts';
import { GO_BACK } from 'constants/navigate';
import AccessContext from 'contexts/AccessContext';
import useAddonsApi from 'hooks/api/actions/useAddonsApi/useAddonsApi';
import useUiConfig from 'hooks/api/getters/useUiConfig/useUiConfig';
import { useOptionalPathParam } from 'hooks/useOptionalPathParam';
import useToast from 'hooks/useToast';
import { formatUnknownError } from 'utils/formatUnknownError';
import { IntegrationEventsModal } from '../IntegrationEvents/IntegrationEventsModal.tsx';
import {
    formatIntegrationApiPath,
    formatIntegrationListPath,
} from '../integrationPaths.ts';
import { formatIntegrationApiCode } from './formatIntegrationApiCode.ts';
import { IntegrationDeleteButton } from './IntegrationDeleteButton.tsx';
import { visibleSections } from './integrationSections.ts';
import { SectionedIntegrationForm } from './SectionedIntegrationForm.tsx';
import { showFirstInvalidSection } from './showFirstInvalidSection.ts';
import { useIntegrationForm } from './useIntegrationForm.ts';
import { useIntegrationSteps } from './useIntegrationSteps.ts';

const StyledDeleteAction = styled('div')({
    marginRight: 'auto',
});

interface IEditSectionedIntegrationProps {
    provider: AddonTypeSchema;
    addon: AddonSchema;
    onSaved: () => void;
    onDeleted: () => void;
    layout?: FormTemplateLayout;
}

export const EditSectionedIntegration = ({
    provider,
    addon,
    onSaved,
    onDeleted,
    layout,
}: IEditSectionedIntegrationProps) => {
    const projectId = useOptionalPathParam('projectId');
    const navigate = useNavigate();
    const { uiConfig } = useUiConfig();
    const { isAdmin } = useContext(AccessContext);
    const { updateAddon, loading: isSaving } = useAddonsApi();
    const { setToastData, setToastApiError } = useToast();
    const [isEventsModalOpen, setIsEventsModalOpen] = useState(false);
    const formId = useId();
    const form = useIntegrationForm(addon);
    const sections = visibleSections(provider, projectId);
    const steps = useIntegrationSteps(sections, 'free');

    const updateIntegration = async (formElement: HTMLFormElement) => {
        if (showFirstInvalidSection({ form, steps, sections, formElement })) {
            return;
        }

        try {
            await updateAddon({ ...form.values, id: addon.id });
            onSaved();
            navigate(formatIntegrationListPath(projectId));
            setToastData({ type: 'success', text: 'Integration updated' });
        } catch (error) {
            setToastApiError(formatUnknownError(error));
        }
    };

    const formatApiCode = () =>
        formatIntegrationApiCode({
            method: 'PUT',
            url: `${uiConfig.unleashUrl}/${formatIntegrationApiPath(projectId)}/${addon.id}`,
            payload: form.values,
        });

    return (
        <>
            <SectionedIntegrationForm
                formId={formId}
                provider={provider}
                sections={sections}
                form={form}
                steps={steps}
                title={`Update ${provider.displayName} integration`}
                reviewTitle='Overview'
                headerAction={
                    isAdmin ? (
                        <Link
                            component='button'
                            type='button'
                            onClick={() => setIsEventsModalOpen(true)}
                        >
                            View events
                        </Link>
                    ) : undefined
                }
                formatApiCode={formatApiCode}
                layout={layout}
                onSubmit={updateIntegration}
                actions={
                    <>
                        <StyledDeleteAction>
                            <IntegrationDeleteButton
                                id={addon.id}
                                onDeleted={onDeleted}
                            />
                        </StyledDeleteAction>
                        <Button type='button' onClick={() => navigate(GO_BACK)}>
                            Cancel
                        </Button>
                        <UpdateButton
                            form={formId}
                            permission={[UPDATE_ADDON, UPDATE_PROJECT_ADDON]}
                            projectId={projectId}
                            disabled={isSaving}
                        >
                            Update integration
                        </UpdateButton>
                    </>
                }
            />
            <IntegrationEventsModal
                addon={addon}
                open={isEventsModalOpen}
                setOpen={setIsEventsModalOpen}
            />
        </>
    );
};
