import { useState } from 'react';
import { styled } from '@mui/material';
import { useNavigate } from 'react-router';
import EditIcon from '@mui/icons-material/Edit';
import PermissionButton from 'component/common/PermissionButton/PermissionButton';
import { Dialogue } from 'component/common/Dialogue/Dialogue';
import { UPDATE_FEATURE } from 'component/providers/AccessProvider/permissions';
import { usePayloadSchemaApi } from 'hooks/api/actions/usePayloadSchemaApi/usePayloadSchemaApi';
import { useFeature } from 'hooks/api/getters/useFeature/useFeature';
import { useCheckProjectPermissions } from 'hooks/useHasAccess';
import useToast from 'hooks/useToast';
import { formatUnknownError } from 'utils/formatUnknownError';
import { ExtraActions } from '../FeatureOverviewMetaData/ExtraActions.tsx';
import { formatPayloadSchemaPath } from './payloadSchemaPaths.ts';
import { deletePayloadSchemaTracking } from './payloadSchemaTracking.ts';
import { schemaFields } from './schemaFields.ts';
import type { JsonSchemaProperty } from 'interfaces/jsonSchema';
import {
    StyledMetaDataItem,
    StyledMetaDataItemLabel,
    StyledMetaDataItemValue,
} from '../FeatureOverviewMetaData/FeatureOverviewMetaData.tsx';

const StyledContainer = styled('div')(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(1),
}));

const StyledHeader = styled('div')({
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
});

const StyledTitle = styled('h2')(({ theme }) => ({
    fontSize: theme.typography.body1.fontSize,
    fontWeight: theme.typography.fontWeightBold,
}));

const StyledCaptionText = styled('p')(({ theme }) => ({
    ...theme.typography.caption,
    color: theme.palette.text.secondary,
}));

const useRemovePayloadSchema = (projectId: string, featureId: string) => {
    const { deletePayloadSchema } = usePayloadSchemaApi({
        project: projectId,
        feature: featureId,
    });
    const { refetchFeature } = useFeature(projectId, featureId);
    const { setToastData } = useToast();

    return async () => {
        await deletePayloadSchema();
        setToastData({ type: 'success', text: 'Payload schema removed' });
        await refetchFeature();
    };
};

interface IPayloadSchemaRowProps {
    projectId: string;
    featureId: string;
    payloadSchema?: JsonSchemaProperty;
}

export const PayloadSchemaOverview = ({
    projectId,
    featureId,
    payloadSchema,
}: IPayloadSchemaRowProps) => {
    const navigate = useNavigate();
    const { fieldNames, hasAdditionalProperties } = schemaFields(payloadSchema);
    const checkPermissions = useCheckProjectPermissions(projectId);
    const removeSchema = useRemovePayloadSchema(projectId, featureId);
    const { setToastApiError } = useToast();
    const [deleteOpen, setDeleteOpen] = useState(false);

    const openEditor = () =>
        navigate(formatPayloadSchemaPath(projectId, featureId));

    return (
        <StyledContainer>
            <StyledHeader>
                <StyledTitle>Payload</StyledTitle>
                {payloadSchema ? (
                    checkPermissions(UPDATE_FEATURE) ? (
                        <ExtraActions
                            tooltipTitle='Payload schema actions'
                            onEdit={openEditor}
                            onDelete={() => setDeleteOpen(true)}
                        />
                    ) : null
                ) : (
                    <PermissionButton
                        size='medium'
                        startIcon={<EditIcon />}
                        permission={UPDATE_FEATURE}
                        projectId={projectId}
                        variant='text'
                        onClick={openEditor}
                    >
                        Add schema
                    </PermissionButton>
                )}
            </StyledHeader>
            {payloadSchema ? (
                <StyledMetaDataItem>
                    <StyledMetaDataItemLabel>
                        JSON schema:
                    </StyledMetaDataItemLabel>
                    <StyledMetaDataItemValue>
                        {fieldNames.length}
                        {hasAdditionalProperties ? '+' : ''} field
                        {fieldNames.length === 1 && !hasAdditionalProperties
                            ? ''
                            : 's'}
                    </StyledMetaDataItemValue>
                </StyledMetaDataItem>
            ) : (
                <StyledCaptionText>
                    Define the structure of this flag's payload so values are
                    validated before they're saved
                </StyledCaptionText>
            )}
            <Dialogue
                open={deleteOpen}
                title='Delete payload schema?'
                primaryButtonText='Delete schema'
                secondaryButtonText='Cancel'
                tracking={deletePayloadSchemaTracking}
                onSubmit={async () => {
                    await removeSchema();
                    setDeleteOpen(false);
                }}
                onError={(error) => setToastApiError(formatUnknownError(error))}
                onClose={() => setDeleteOpen(false)}
            >
                Variant payloads will no longer be validated, and the payload
                form will be replaced with a plain JSON editor.
            </Dialogue>
        </StyledContainer>
    );
};
