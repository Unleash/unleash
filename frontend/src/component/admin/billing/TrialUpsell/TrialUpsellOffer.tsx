import { styled, Tooltip, Typography } from '@mui/material';
import { formatDuration } from 'date-fns';
import { TimeAgo } from 'component/common/TimeAgo/TimeAgo';
import type { InstanceCredit } from 'interfaces/instance';
import { formatDateYMDHM } from 'utils/formatDate';
import { isActiveCampaign, sumActiveOfferCents } from 'utils/instanceCredits';
import { formatCurrency } from '../BillingInvoices/BillingInvoice/formatCurrency.ts';

const StyledOfferCard = styled('div')(({ theme }) => ({
    padding: theme.spacing(2),
    overflowWrap: 'anywhere',
    borderRadius: theme.shape.borderRadiusMedium,
    border: `1px solid ${theme.palette.primary.containerBorder}`,
    backgroundColor: theme.palette.primary.container,
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(1),
}));

const StyledOfferTitle = styled(Typography)(({ theme }) => ({
    fontWeight: theme.typography.fontWeightBold,
    fontSize: theme.fontSizes.mainHeader,
}));

const StyledSecondary = styled(Typography)(({ theme }) => ({
    fontSize: theme.fontSizes.smallerBody,
    color: theme.palette.text.secondary,
}));

const StyledDeadline = styled('span')({
    textDecoration: 'underline dotted',
    cursor: 'help',
});

const StyledEndedOffers = styled('div')({
    overflowWrap: 'anywhere',
});

export const formatCredit = (cents: number) =>
    formatCurrency(cents / 100, 'USD');

type OfferProps = {
    credits: InstanceCredit[];
};

export const TrialUpsellOfferView = ({
    credits,
    locale,
}: OfferProps & { locale: string }) => {
    const active = credits.filter(isActiveCampaign);
    if (active.length === 0) return null;

    return (
        <StyledOfferCard>
            <StyledOfferTitle>
                {`You get ${formatCredit(sumActiveOfferCents(active))} in credit`}
            </StyledOfferTitle>
            {active.map(({ amountCents, campaign }) => (
                <div key={campaign.code}>
                    <Typography variant='body2'>
                        Limited offer: ends{' '}
                        <Tooltip
                            title={formatDateYMDHM(
                                campaign.redeemableUntil,
                                locale,
                            )}
                            arrow
                        >
                            <StyledDeadline tabIndex={0}>
                                <TimeAgo date={campaign.redeemableUntil} />
                            </StyledDeadline>
                        </Tooltip>
                        , while spots last.
                    </Typography>
                    <Typography variant='body2'>
                        {`Once claimed, your credit is valid for ${formatDuration({ months: campaign.creditValidMonths })}.`}
                    </Typography>
                    <StyledSecondary sx={{ mt: 0.5 }}>
                        {`From ${campaign.name} · code ${campaign.code}`}
                        {active.length > 1 && ` · ${formatCredit(amountCents)}`}
                    </StyledSecondary>
                </div>
            ))}
        </StyledOfferCard>
    );
};

export const EndedOffers = ({ credits }: OfferProps) => {
    const ended = credits.filter((credit) => !isActiveCampaign(credit));
    if (ended.length === 0) return null;

    return (
        <StyledEndedOffers>
            {ended.map(({ amountCents, campaign }) => (
                <StyledSecondary key={campaign.code}>
                    {`${campaign.code} · ${formatCredit(amountCents)} · This offer has ended`}
                </StyledSecondary>
            ))}
        </StyledEndedOffers>
    );
};
