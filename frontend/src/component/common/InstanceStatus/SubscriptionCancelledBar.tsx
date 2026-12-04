import { type FC, useContext } from 'react';
import { Button, styled, Typography } from '@mui/material';
import WarningAmber from '@mui/icons-material/WarningAmber';
import { addDays } from 'date-fns';
import { useNavigate } from 'react-router';
import AccessContext from 'contexts/AccessContext';
import { ADMIN } from 'component/providers/AccessProvider/permissions';
import { useLocationSettings } from 'hooks/useLocationSettings';
import { type IInstanceStatus, InstanceState } from 'interfaces/instance';
import { formatApiPath } from 'utils/formatPath';
import { DELETION_DAYS_AFTER_ACCESS_ENDS } from 'component/admin/billing/SubscriptionCancellation/SubscriptionCancellation';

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

const StyledWarningIcon = styled(WarningAmber)(({ theme }) => ({
    color: theme.palette.warning.main,
}));

const StyledButton = styled(Button)(({ theme }) => ({
    whiteSpace: 'nowrap',
    marginLeft: theme.spacing(2),
}));

export const showsSubscriptionCancellation = (
    instanceStatus: IInstanceStatus | undefined,
    subscriptionCancellation: boolean,
): boolean =>
    subscriptionCancellation &&
    instanceStatus?.billing === 'pay-as-you-go' &&
    (instanceStatus.state === InstanceState.CHURNED ||
        (instanceStatus.state === InstanceState.ACTIVE &&
            Boolean(instanceStatus.subscriptionAccessEndsAt)));

export const SubscriptionCancelledBar: FC<{
    instanceStatus: IInstanceStatus;
}> = ({ instanceStatus }) => {
    const { hasAccess } = useContext(AccessContext);
    const { locationSettings } = useLocationSettings();
    const navigate = useNavigate();
    const { state, subscriptionAccessEndsAt } = instanceStatus;

    const formatDate = (date: Date | string) =>
        new Date(date).toLocaleDateString(locationSettings.locale, {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
        });

    if (state === InstanceState.ACTIVE && subscriptionAccessEndsAt) {
        return (
            <StyledWarningBar>
                <StyledWarningIcon />
                <Typography
                    sx={(theme) => ({ fontSize: theme.fontSizes.smallBody })}
                >
                    <strong>Your subscription has been cancelled.</strong>{' '}
                    Access ends on {formatDate(subscriptionAccessEndsAt)}.
                </Typography>
                {hasAccess(ADMIN) ? (
                    <StyledButton
                        variant='outlined'
                        onClick={() => navigate('/admin/billing')}
                    >
                        Resume subscription
                    </StyledButton>
                ) : null}
            </StyledWarningBar>
        );
    }

    return (
        <StyledWarningBar>
            <StyledWarningIcon />
            <Typography
                sx={(theme) => ({ fontSize: theme.fontSizes.smallBody })}
            >
                {subscriptionAccessEndsAt ? (
                    <>
                        <strong>
                            Your subscription ended on{' '}
                            {formatDate(subscriptionAccessEndsAt)}.
                        </strong>{' '}
                        The instance will be deleted after{' '}
                        {formatDate(
                            addDays(
                                new Date(subscriptionAccessEndsAt),
                                DELETION_DAYS_AFTER_ACCESS_ENDS,
                            ),
                        )}
                        .{' '}
                        {hasAccess(ADMIN)
                            ? null
                            : 'Ask an admin to reactivate it.'}
                    </>
                ) : (
                    <>
                        <strong>Your subscription has ended.</strong> The
                        instance will be deleted soon.{' '}
                        <a href='mailto:support@getunleash.io?subject=Reactivating my subscription'>
                            Contact us
                        </a>{' '}
                        to keep it.
                    </>
                )}
            </Typography>
            {subscriptionAccessEndsAt && hasAccess(ADMIN) ? (
                <StyledButton
                    variant='contained'
                    href={formatApiPath('api/admin/invoices/checkout')}
                >
                    Reactivate subscription
                </StyledButton>
            ) : null}
        </StyledWarningBar>
    );
};
