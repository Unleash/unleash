import { useContext } from 'react';
import AccessContext from 'contexts/AccessContext';
import {
    CREATE_SEGMENT,
    UPDATE_PROJECT_SEGMENT,
} from 'component/providers/AccessProvider/permissions';
import { useOptionalPathParam } from 'hooks/useOptionalPathParam';

const permissions = [CREATE_SEGMENT, UPDATE_PROJECT_SEGMENT];

export const useCreateSegmentLink = () => {
    const projectId = useOptionalPathParam('projectId');
    const { hasAccess } = useContext(AccessContext);

    return {
        projectId,
        permissions,
        path: projectId
            ? `/projects/${projectId}/settings/segments/create`
            : '/segments/create',
        canCreate: hasAccess(permissions, projectId),
    };
};
