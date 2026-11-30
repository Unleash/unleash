import type { FC } from 'react';
import { styled, Tooltip } from '@mui/material';
import { EnterpriseBadge } from 'component/common/EnterpriseBadge/EnterpriseBadge';
import { ScreenReaderOnly } from 'component/common/ScreenReaderOnly/ScreenReaderOnly';

const StyledBadge = styled('span')({
    flex: 'none',
    display: 'inline-flex',
    marginLeft: 'auto',
});

export const SidebarEnterpriseBadge: FC = () => (
    <Tooltip title='This is an Enterprise feature' describeChild>
        <StyledBadge>
            <span aria-hidden>
                <EnterpriseBadge />
            </span>
            <ScreenReaderOnly as='span'> (Enterprise feature)</ScreenReaderOnly>
        </StyledBadge>
    </Tooltip>
);
