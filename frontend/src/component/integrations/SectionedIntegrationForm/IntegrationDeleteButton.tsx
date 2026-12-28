import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Alert } from '@mui/material';
import type { AddonSchema } from 'openapi';
import { Dialogue } from 'component/common/Dialogue/Dialogue';
import PermissionButton from 'component/common/PermissionButton/PermissionButton';
import { DELETE_ADDON } from 'component/providers/AccessProvider/permissions';
import useAddonsApi from 'hooks/api/actions/useAddonsApi/useAddonsApi';
import { useOptionalPathParam } from 'hooks/useOptionalPathParam';
import useToast from 'hooks/useToast';
import { formatUnknownError } from 'utils/formatUnknownError';
import { formatIntegrationListPath } from '../integrationPaths.ts';

interface IIntegrationDeleteButtonProps {
    id: AddonSchema['id'];
    onDeleted: () => void;
}

export const IntegrationDeleteButton = ({
    id,
    onDeleted,
}: IIntegrationDeleteButtonProps) => {
    const [isConfirming, setIsConfirming] = useState(false);
    const { removeAddon, loading: isDeleting } = useAddonsApi();
    const { setToastData, setToastApiError } = useToast();
    const navigate = useNavigate();
    const projectId = useOptionalPathParam('projectId');

    const deleteIntegration = async () => {
        try {
            await removeAddon(id);
            onDeleted();
            navigate(formatIntegrationListPath(projectId));
            setToastData({ type: 'success', text: 'Integration deleted' });
        } catch (error) {
            setIsConfirming(false);
            setToastApiError(formatUnknownError(error));
        }
    };

    return (
        <>
            <PermissionButton
                type='button'
                variant='text'
                color='error'
                permission={DELETE_ADDON}
                onClick={() => setIsConfirming(true)}
            >
                Delete integration
            </PermissionButton>
            <Dialogue
                open={isConfirming}
                title='Delete integration?'
                onClick={deleteIntegration}
                disabledPrimaryButton={isDeleting}
                onClose={() => setIsConfirming(false)}
            >
                <Alert severity='warning'>
                    Deleting this integration instance will delete all its
                    configuration. It will stop working immediately.
                </Alert>
            </Dialogue>
        </>
    );
};
