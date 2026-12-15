import { PageContent } from 'component/common/PageContent/PageContent';
import { useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { ADMIN } from 'component/providers/AccessProvider/permissions';
import { ConditionallyRender } from 'component/common/ConditionallyRender/ConditionallyRender';
import { PermissionGuard } from 'component/common/PermissionGuard/PermissionGuard';
import { useInstanceStatus } from 'hooks/api/getters/useInstanceStatus/useInstanceStatus';
import { Alert, Box, Paper, styled, Typography } from '@mui/material';
import { BillingDashboard } from './BillingDashboard/BillingDashboard.tsx';
import { BillingHistory } from './BillingHistory/BillingHistory.tsx';
import useInvoices from 'hooks/api/getters/useInvoices/useInvoices';
import { BillingInvoices } from './BillingInvoices/BillingInvoices.tsx';
import { BillingInfo } from './BillingInfo/BillingInfo.tsx';
import { CreditBalance } from './CreditBalance/CreditBalance.tsx';
import {
    CancelledSubscriptionNotice,
    CancelSubscription,
    EndedSubscriptionNotice,
} from './SubscriptionCancellation/SubscriptionCancellation.tsx';
import useUiConfig from 'hooks/api/getters/useUiConfig/useUiConfig.ts';
import { TrialUpsell } from './TrialUpsell/TrialUpsell.tsx';
import { isTrialInstance } from 'utils/instanceTrial';

const StyledHeader = styled(Typography)(({ theme }) => ({
    fontSize: theme.fontSizes.mainHeader,
    color: theme.palette.text.primary,
}));

const StyledPageGrid = styled(Box)(({ theme }) => ({
    display: 'grid',
    gridTemplateColumns: '1fr 320px',
    gap: theme.spacing(2),
    [theme.breakpoints.down('md')]: {
        display: 'flex',
        flexDirection: 'column-reverse',
    },
}));

const StyledDetailedBillingContainer = styled(Box)(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(4),
}));

const StyledSideColumn = styled(Box)(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(2),
}));

const StyledTrialUpsellPaper = styled(Paper)(({ theme }) => ({
    padding: theme.spacing(3, 4, 4),
    borderRadius: theme.shape.borderRadius,
}));

const checkoutErrorMessages = new Map([
    [
        'in-progress',
        'Checkout is still being prepared. Please try again later.',
    ],
    [
        'already-completed',
        'Checkout already completed. Check your subscription before trying again.',
    ],
    ['failed', 'Could not open Checkout. Please try again.'],
]);

export const Billing = () => {
    const [searchParams] = useSearchParams();
    const checkoutError = checkoutErrorMessages.get(
        searchParams.get('checkoutError') ?? '',
    );
    const checkoutAlert = checkoutError ? (
        <Alert severity='error'>{checkoutError}</Alert>
    ) : null;
    const {
        isBilling,
        instanceStatus,
        refetchInstanceStatus,
        refresh,
        loading,
    } = useInstanceStatus();
    const { invoices } = useInvoices();
    const {
        uiConfig: { billing },
    } = useUiConfig();

    const eligibleForDetailedBilling =
        billing === 'pay-as-you-go' || billing === 'enterprise-consumption';

    useEffect(() => {
        const hardRefresh = async () => {
            await refresh();
            refetchInstanceStatus();
        };
        hardRefresh();
    }, [refetchInstanceStatus, refresh]);

    if (
        isTrialInstance(instanceStatus) &&
        eligibleForDetailedBilling &&
        invoices.length === 0
    ) {
        return (
            <StyledDetailedBillingContainer>
                <StyledHeader>Billing</StyledHeader>
                {checkoutAlert}
                <StyledTrialUpsellPaper elevation={1}>
                    <TrialUpsell />
                </StyledTrialUpsellPaper>
            </StyledDetailedBillingContainer>
        );
    }

    if (eligibleForDetailedBilling) {
        return (
            <StyledDetailedBillingContainer>
                <StyledHeader>Usage and invoices</StyledHeader>
                {checkoutAlert}
                <StyledPageGrid>
                    <BillingInvoices />
                    <StyledSideColumn>
                        <CancelledSubscriptionNotice />
                        <EndedSubscriptionNotice />
                        <CreditBalance />
                        <BillingInfo />
                        <CancelSubscription />
                    </StyledSideColumn>
                </StyledPageGrid>
            </StyledDetailedBillingContainer>
        );
    }

    return (
        <div>
            <PageContent header='Billing' isLoading={loading}>
                {checkoutAlert}
                <ConditionallyRender
                    condition={isBilling}
                    show={
                        <PermissionGuard permissions={ADMIN}>
                            <>
                                <BillingDashboard />
                                <BillingHistory data={invoices} />
                            </>
                        </PermissionGuard>
                    }
                    elseShow={
                        <Alert severity='error'>
                            Billing is not enabled for this instance.
                        </Alert>
                    }
                />
            </PageContent>
        </div>
    );
};
