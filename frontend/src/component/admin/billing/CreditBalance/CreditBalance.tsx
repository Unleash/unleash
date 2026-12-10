import type { FC } from 'react';
import { Paper, styled, Typography } from '@mui/material';
import { useInstanceCredits } from 'hooks/api/getters/useInstanceCredits/useInstanceCredits';
import { useInstanceStatus } from 'hooks/api/getters/useInstanceStatus/useInstanceStatus';
import useUiConfig from 'hooks/api/getters/useUiConfig/useUiConfig';
import { type InstanceCredit, InstanceState } from 'interfaces/instance';

const StyledCard = styled(Paper)(({ theme }) => ({
    padding: theme.spacing(2),
    borderRadius: theme.shape.borderRadiusLarge,
    boxShadow: theme.boxShadows.card,
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(1),
}));

const StyledAmountLeft = styled('span')(({ theme }) => ({
    fontSize: theme.fontSizes.largeHeader,
    fontWeight: theme.typography.fontWeightBold,
}));

const StyledSecondary = styled(Typography)(({ theme }) => ({
    fontSize: theme.fontSizes.smallBody,
    color: theme.palette.text.secondary,
}));

const formatUsd = (cents: number) =>
    new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    }).format(cents / 100);

const sumCents = (
    credits: InstanceCredit[],
    field: 'amountCents' | 'usedCents',
) => credits.reduce((sum, credit) => sum + credit[field], 0);

export const CreditBalance: FC = () => {
    const {
        uiConfig: { billing },
    } = useUiConfig();
    const { instanceStatus } = useInstanceStatus();
    const { credits } = useInstanceCredits();
    const redeemed = credits.filter(({ status }) => status === 'redeemed');
    const expired = credits.filter(({ status }) => status === 'expired');
    const shown = redeemed.length > 0 ? redeemed : expired;

    if (
        billing !== 'pay-as-you-go' ||
        instanceStatus?.state !== InstanceState.ACTIVE ||
        shown.length === 0
    ) {
        return null;
    }

    const totalCents = sumCents(shown, 'amountCents');
    const leftCents = totalCents - sumCents(shown, 'usedCents');

    // Used-up credit also ends as `expired`, so only unused credit counts here.
    if (redeemed.length === 0 && leftCents > 0) {
        return (
            <StyledCard>
                <Typography variant='h3'>Credit expired</Typography>
                <StyledSecondary>
                    {`Your remaining ${formatUsd(leftCents)} in credit has expired. We charge your card for new invoices.`}
                </StyledSecondary>
            </StyledCard>
        );
    }

    return (
        <StyledCard>
            <Typography variant='h3'>Credit left</Typography>
            <Typography>
                <StyledAmountLeft>{formatUsd(leftCents)}</StyledAmountLeft> of{' '}
                {formatUsd(totalCents)}
            </Typography>
            <StyledSecondary>
                {leftCents > 0
                    ? 'Your credit pays for your monthly invoices until it is used up or expires. After that, we charge your card. The balance updates after each invoice.'
                    : 'You have used all your credit. We charge your card for new invoices.'}
            </StyledSecondary>
        </StyledCard>
    );
};
