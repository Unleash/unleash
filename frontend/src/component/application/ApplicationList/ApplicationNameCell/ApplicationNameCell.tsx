import { styled, Tooltip } from '@mui/material';
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded';
import type { ApplicationLinkedTokenSchema } from 'openapi';
import {
    READ_CLIENT_API_TOKEN,
    READ_FRONTEND_API_TOKEN,
} from '@server/types/permissions';
import { LinkCell } from 'component/common/Table/cells/LinkCell/LinkCell';
import { useHasRootAccess } from 'hooks/useHasAccess';
import { displayApplicationName } from 'utils/displayApplicationName';
import { buildTokenNotices } from '../../buildTokenNotices.ts';

type LinkedToken = Pick<
    ApplicationLinkedTokenSchema,
    'environment' | 'expiresAt'
>;

const StyledWarning = styled('span')(({ theme }) => ({
    display: 'inline-flex',
    marginLeft: theme.spacing(1),
    verticalAlign: 'middle',
}));

const tokenNotices = (tokens: LinkedToken[], allTokensVisible: boolean) =>
    buildTokenNotices(
        [...Map.groupBy(tokens, ({ environment }) => environment)].map(
            ([name, tokens]) => ({ name, tokens }),
        ),
        allTokensVisible,
    );

interface IApplicationNameCellProps {
    appName: string;
    description?: string;
    linkedTokens?: LinkedToken[];
}

export const ApplicationNameCell = ({
    appName,
    description,
    linkedTokens = [],
}: IApplicationNameCellProps) => {
    const readsBackendTokens = useHasRootAccess(READ_CLIENT_API_TOKEN);
    const readsFrontendTokens = useHasRootAccess(READ_FRONTEND_API_TOKEN);
    const notices = tokenNotices(
        linkedTokens,
        readsBackendTokens && readsFrontendTokens,
    );

    return (
        <LinkCell
            title={displayApplicationName(appName)}
            to={`/applications/${encodeURIComponent(appName)}`}
            subtitle={description}
        >
            {notices.length > 0 ? (
                <Tooltip
                    arrow
                    title={notices.map((notice) => (
                        <div key={notice}>{notice}</div>
                    ))}
                >
                    <StyledWarning role='img' aria-label={notices.join('. ')}>
                        <WarningAmberRounded
                            aria-hidden
                            color='warning'
                            fontSize='small'
                        />
                    </StyledWarning>
                </Tooltip>
            ) : null}
        </LinkCell>
    );
};
