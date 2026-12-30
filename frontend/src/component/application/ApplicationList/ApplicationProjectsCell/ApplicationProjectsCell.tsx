import { Tooltip, Typography } from '@mui/material';
import type { ApplicationLinkedTokenSchema } from 'openapi';
import { TextCell } from 'component/common/Table/cells/TextCell/TextCell';
import { isTokenExpired } from '../../isTokenExpired.ts';
import { pluralize } from '../../pluralize.ts';

interface IApplicationProjectsCellProps {
    linkedTokens?: ApplicationLinkedTokenSchema[];
}

export const ApplicationProjectsCell = ({
    linkedTokens = [],
}: IApplicationProjectsCellProps) => {
    const projects = new Set(
        linkedTokens
            .filter((token) => !isTokenExpired(token))
            .flatMap((token) => token.projects),
    );

    if (projects.size === 0) {
        return (
            <TextCell>
                <Tooltip
                    arrow
                    title='No active linked token. Open the application to see observed projects.'
                >
                    <Typography
                        component='span'
                        variant='inherit'
                        color='text.secondary'
                        tabIndex={0}
                    >
                        —
                    </Typography>
                </Tooltip>
            </TextCell>
        );
    }

    return (
        <TextCell>
            {projects.has('*')
                ? 'All projects'
                : pluralize(projects.size, 'project')}
        </TextCell>
    );
};
