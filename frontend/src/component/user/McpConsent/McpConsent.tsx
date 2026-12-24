import { Alert, Button, styled, Typography } from '@mui/material';
import { useEffect, useState } from 'react';
import GeneralSelect from 'component/common/GeneralSelect/GeneralSelect';
import NotFound from 'component/common/NotFound/NotFound';
import { BAD_REQUEST } from 'constants/statusCodes';
import { useMcpPendingAuthorization } from 'hooks/api/getters/useMcpPendingAuthorization/useMcpPendingAuthorization';
import { useMcpPendingAuthorizationApi } from 'hooks/api/actions/useMcpPendingAuthorizationApi/useMcpPendingAuthorizationApi';
import useQueryParams from 'hooks/useQueryParams';
import { useUiFlag } from 'hooks/useUiFlag';
import { BadRequestError, ResponseError } from 'utils/apiUtils';
import type { AnswerMcpPendingAuthorizationSchemaDecision } from 'openapi';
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

const StyledButtons = styled('div')(({ theme }) => ({
    display: 'flex',
    gap: theme.spacing(2),
}));

const expiresInDaysOptions = [
    { key: '1', label: '1 day' },
    { key: '7', label: '7 days' },
    { key: '30', label: '30 days' },
];

type AnswerStatus = 'unanswered' | 'sending' | 'expired' | 'failed';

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

const EmbeddedPage = () => (
    <AuthPageLayout>
        <StyledContainer>
            <Typography variant='h2'>Open this page in its own tab</Typography>
            <Typography>
                Unleash doesn't show app sign-ins inside another page.
            </Typography>
        </StyledContainer>
    </AuthPageLayout>
);

// Allow only works once it has been shown in a focused window for a second, so a click meant
// for another window can't press it. A second is a guess: long enough to notice the page first.
const useWindowFocusedForASecond = (buttonsShown: boolean) => {
    const [focusedForASecond, setFocusedForASecond] = useState(false);

    useEffect(() => {
        if (!buttonsShown) {
            return;
        }
        let timer: ReturnType<typeof setTimeout>;
        const onFocus = () => {
            clearTimeout(timer);
            timer = setTimeout(() => setFocusedForASecond(true), 1000);
        };
        const onBlur = () => {
            clearTimeout(timer);
            setFocusedForASecond(false);
        };

        if (document.hasFocus()) {
            onFocus();
        }
        window.addEventListener('focus', onFocus);
        window.addEventListener('blur', onBlur);

        return () => {
            clearTimeout(timer);
            window.removeEventListener('focus', onFocus);
            window.removeEventListener('blur', onBlur);
        };
    }, [buttonsShown]);

    return focusedForASecond;
};

const McpConsentRequest = ({ requestId }: { requestId: string }) => {
    const { pendingAuthorization, error } =
        useMcpPendingAuthorization(requestId);
    const { answerPendingAuthorization } = useMcpPendingAuthorizationApi();
    const [answerStatus, setAnswerStatus] =
        useState<AnswerStatus>('unanswered');
    const [expiresInDays, setExpiresInDays] = useState('7');
    const sending = answerStatus === 'sending';
    const focusedForASecond = useWindowFocusedForASecond(
        Boolean(pendingAuthorization),
    );

    const send = async (
        decision: AnswerMcpPendingAuthorizationSchemaDecision,
    ) => {
        setAnswerStatus('sending');
        try {
            const { redirectUrl } = await answerPendingAuthorization({
                requestId,
                decision,
                expiresInDays: Number(expiresInDays),
            });
            window.location.replace(redirectUrl);
        } catch (sendError) {
            setAnswerStatus(
                sendError instanceof BadRequestError ? 'expired' : 'failed',
            );
        }
    };

    if (
        answerStatus === 'expired' ||
        (error instanceof ResponseError && error.status === BAD_REQUEST)
    ) {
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
            <GeneralSelect
                label='Stay connected for'
                options={expiresInDaysOptions}
                value={expiresInDays}
                onChange={setExpiresInDays}
                disabled={sending}
            />
            {answerStatus === 'failed' ? (
                <Alert severity='error'>
                    Unleash couldn't send your answer. Reload the page and try
                    again.
                </Alert>
            ) : null}
            <StyledButtons>
                <Button
                    variant='contained'
                    disabled={sending || !focusedForASecond}
                    onClick={() => send('allow')}
                >
                    Allow
                </Button>
                <Button disabled={sending} onClick={() => send('deny')}>
                    Deny
                </Button>
            </StyledButtons>
        </StyledContainer>
    );
};

export const McpConsent = () => {
    const enabled = useUiFlag('mcpConsentStep');
    const requestId = useQueryParams().get('request_id') ?? '';

    if (!enabled) {
        return <NotFound />;
    }

    if (window.self !== window.top) {
        return <EmbeddedPage />;
    }

    return (
        <AuthPageLayout>
            <McpConsentRequest requestId={requestId} />
        </AuthPageLayout>
    );
};
