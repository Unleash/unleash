import { styled, Button, Typography } from '@mui/material';
import {
    type IInstanceStatus,
    InstancePlan,
    InstanceState,
} from 'interfaces/instance';
import { INSTANCE_STATUS_BAR_ID } from 'utils/testIds';
import InfoOutlined from '@mui/icons-material/InfoOutlined';
import WarningAmber from '@mui/icons-material/WarningAmber';
import { useNavigate } from 'react-router';
import { useContext, type ReactNode } from 'react';
import AccessContext from 'contexts/AccessContext';
import { ADMIN } from 'component/providers/AccessProvider/permissions';
import {
    trialHasExpired,
    trialExpiresSoon,
    isTrialInstance,
} from 'utils/instanceTrial';
import { formatDistanceToNowStrict, parseISO } from 'date-fns';
import useUiConfig from '../../../hooks/api/getters/useUiConfig/useUiConfig.ts';
import { useInstanceCredits } from 'hooks/api/getters/useInstanceCredits/useInstanceCredits';
import {
    filterUnredeemedCredits,
    isActiveCampaign,
} from 'utils/instanceCredits';

const StyledWarningBar = styled('aside')(({ theme }) => ({
    position: 'relative',
    zIndex: 1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: theme.spacing(1),
    gap: theme.spacing(1),
    borderBottom: '1px solid',
    borderColor: theme.palette.warning.containerBorder,
    background: theme.palette.warning.container,
    color: theme.palette.warning.onContainer,
}));

const StyledInfoBar = styled('aside')(({ theme }) => ({
    position: 'relative',
    zIndex: 1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: theme.spacing(1),
    gap: theme.spacing(1),
    borderBottom: '1px solid',
    borderColor: theme.palette.info.containerBorder,
    background: theme.palette.info.container,
    color: theme.palette.info.onContainer,
}));

const StyledButton = styled(Button)(({ theme }) => ({
    whiteSpace: 'nowrap',
    minWidth: '8rem',
    marginLeft: theme.spacing(2),
}));

const StyledWarningIcon = styled(WarningAmber)(({ theme }) => ({
    color: theme.palette.warning.main,
}));

const StyledInfoIcon = styled(InfoOutlined)(({ theme }) => ({
    color: theme.palette.info.main,
}));

interface IInstanceStatusBarProps {
    instanceStatus: IInstanceStatus;
    setDialogOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

export const InstanceStatusBar = ({
    instanceStatus,
    setDialogOpen,
}: IInstanceStatusBarProps) => {
    if (trialHasExpired(instanceStatus)) {
        return (
            <StatusBarExpired
                instanceStatus={instanceStatus}
                setDialogOpen={setDialogOpen}
            />
        );
    }

    if (trialExpiresSoon(instanceStatus)) {
        return (
            <StatusBarExpiresSoon
                instanceStatus={instanceStatus}
                setDialogOpen={setDialogOpen}
            />
        );
    }

    if (isTrialInstance(instanceStatus)) {
        return (
            <StatusBarExpiresLater
                instanceStatus={instanceStatus}
                setDialogOpen={setDialogOpen}
            />
        );
    }

    return null;
};

const TrialStatusBar = ({
    instanceStatus,
    setDialogOpen,
    warning = false,
    children,
}: IInstanceStatusBarProps & { warning?: boolean; children: ReactNode }) => {
    const { uiConfig } = useUiConfig();
    const isPaygTrial =
        uiConfig.billing === 'pay-as-you-go' &&
        (instanceStatus.state === InstanceState.TRIAL ||
            instanceStatus.state === InstanceState.EXPIRED);
    const { credits } = useInstanceCredits(isPaygTrial);
    const hasCampaignOffer =
        isPaygTrial && filterUnredeemedCredits(credits).some(isActiveCampaign);
    const Bar = warning ? StyledWarningBar : StyledInfoBar;
    const Icon = warning ? StyledWarningIcon : StyledInfoIcon;

    return (
        <Bar data-testid={INSTANCE_STATUS_BAR_ID}>
            <Icon />
            <Typography
                sx={(theme) => ({ fontSize: theme.fontSizes.smallBody })}
            >
                {children}
                {hasCampaignOffer &&
                    ' Add a payment method at checkout to claim your campaign credit while spots last.'}
            </Typography>
            <BillingLink
                instanceStatus={instanceStatus}
                setDialogOpen={setDialogOpen}
                hasCampaignOffer={hasCampaignOffer}
            />
        </Bar>
    );
};

const StatusBarExpired = (props: IInstanceStatusBarProps) => (
    <TrialStatusBar {...props} warning>
        <strong>Warning!</strong> Your free {props.instanceStatus.plan} trial
        has expired. <strong>Upgrade trial</strong> otherwise your{' '}
        <strong>account will be deleted.</strong>
    </TrialStatusBar>
);

const StatusBarExpiresSoon = (props: IInstanceStatusBarProps) => {
    const timeRemaining = formatDistanceToNowStrict(
        parseISO(props.instanceStatus.trialExpiry!),
        { roundingMethod: 'floor' },
    );

    return (
        <TrialStatusBar {...props}>
            <strong>Heads up!</strong>
            {' You have'} <strong>{timeRemaining}</strong>
            {' left of your free'} {props.instanceStatus.plan} trial.
        </TrialStatusBar>
    );
};

const StatusBarExpiresLater = (props: IInstanceStatusBarProps) => (
    <TrialStatusBar {...props}>
        <strong>Heads up!</strong> You're currently on a free{' '}
        {props.instanceStatus.plan} trial account.
    </TrialStatusBar>
);

const BillingLink = ({
    instanceStatus,
    setDialogOpen,
    hasCampaignOffer,
}: IInstanceStatusBarProps & { hasCampaignOffer: boolean }) => {
    const { hasAccess } = useContext(AccessContext);
    const { uiConfig } = useUiConfig();
    const navigate = useNavigate();

    if (!hasAccess(ADMIN)) {
        return null;
    }

    if (
        instanceStatus.plan === InstancePlan.ENTERPRISE &&
        uiConfig.billing !== 'pay-as-you-go'
    ) {
        return null;
    }

    const onClick = () => {
        if (
            !hasCampaignOffer &&
            instanceStatus.plan === InstancePlan.ENTERPRISE &&
            instanceStatus.billing === 'pay-as-you-go'
        ) {
            setDialogOpen(true);
        } else {
            navigate('/admin/billing');
        }
    };

    return (
        <StyledButton onClick={onClick} variant='outlined'>
            {hasCampaignOffer ? 'Go to Billing' : 'Upgrade trial'}
        </StyledButton>
    );
};
