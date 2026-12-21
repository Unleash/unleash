import { styled, Typography } from '@mui/material';
import NotFound from 'component/common/NotFound/NotFound';
import { BAD_REQUEST } from 'constants/statusCodes';
import { useMcpPendingAuthorization } from 'hooks/api/getters/useMcpPendingAuthorization/useMcpPendingAuthorization';
import useQueryParams from 'hooks/useQueryParams';
import { useUiFlag } from 'hooks/useUiFlag';
import { ResponseError } from 'utils/apiUtils';
import { AuthPageLayout } from '../common/AuthPageLayout';

const StyledContainer = styled('div')(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(2),
}));

const StyledAddress = styled(Typography)(({ theme }) => ({
    fontWeight: theme.typography.fontWeightBold,
    overflowWrap: 'anywhere',
    padding: theme.spacing(1, 1.5),
    borderRadius: theme.shape.borderRadius,
    backgroundColor: theme.palette.background.elevation1,
}));

const ExpiredRequest = () => (
    <StyledContainer>
        <Typography variant='h2'>
            This sign-in is invalid or has expired
        </Typography>
        <Typography>Start it again from the app.</Typography>
    </StyledContainer>
);

const LoadFailed = () => (
    <StyledContainer>
        <Typography variant='h2'>Unleash couldn't load this sign-in</Typography>
        <Typography>Reload the page to try again.</Typography>
    </StyledContainer>
);

const McpConsentRequest = ({ requestId }: { requestId: string }) => {
    const { pendingAuthorization, error } =
        useMcpPendingAuthorization(requestId);

    if (error instanceof ResponseError && error.status === BAD_REQUEST) {
        return <ExpiredRequest />;
    }
    if (error) {
        return <LoadFailed />;
    }
    if (!pendingAuthorization) {
        return null;
    }

    return (
        <StyledContainer>
            <Typography variant='h2'>
                {pendingAuthorization.clientName
                    ? `${pendingAuthorization.clientName} wants to connect to Unleash`
                    : 'An app wants to connect to Unleash'}
            </Typography>
            <Typography>
                If you allow it, Unleash sends you to this address:
            </Typography>
            <StyledAddress>{pendingAuthorization.redirectUri}</StyledAddress>
            <Typography>
                The app chose its own name, so check the address. If you don't
                recognize it, or you didn't start this sign-in, don't continue.
            </Typography>
            <Typography>
                The app can read and change things in Unleash with your
                permissions.
            </Typography>
        </StyledContainer>
    );
};

export const McpConsent = () => {
    const enabled = useUiFlag('mcpConsentStep');
    const requestId = useQueryParams().get('request_id') ?? '';

    if (!enabled) {
        return <NotFound />;
    }

    return (
        <AuthPageLayout>
            <McpConsentRequest requestId={requestId} />
        </AuthPageLayout>
    );
};
