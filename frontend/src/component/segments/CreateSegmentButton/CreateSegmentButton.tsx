import PermissionButton from 'component/common/PermissionButton/PermissionButton';
import { NAVIGATE_TO_CREATE_SEGMENT } from 'utils/testIds';
import { useNavigate } from 'react-router';
import { useCreateSegmentLink } from 'component/segments/hooks/useCreateSegmentLink';
import type { FC } from 'react';

export const CreateSegmentButton: FC = () => {
    const { projectId, path, permissions } = useCreateSegmentLink();
    const navigate = useNavigate();

    return (
        <PermissionButton
            onClick={() => navigate(path)}
            permission={permissions}
            projectId={projectId}
            data-testid={NAVIGATE_TO_CREATE_SEGMENT}
        >
            New segment
        </PermissionButton>
    );
};
