import { useContext } from 'react';
import { Alert, Button, Link, styled, Typography } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { formatApiPath } from 'utils/formatPath';
import LenovoLogo from 'assets/logos/lenovo.svg?react';
import AccessContext from 'contexts/AccessContext';
import { ADMIN } from 'component/providers/AccessProvider/permissions';
import { useInstancePrices } from 'hooks/api/getters/useInstancePrices/useInstancePrices';
import { useInstanceStatus } from 'hooks/api/getters/useInstanceStatus/useInstanceStatus';
import DockerLogo from 'assets/logos/docker.svg?react';
import VisaLogo from 'assets/logos/visa.svg?react';
import SamsungLogo from 'assets/logos/samsung.svg?react';
import LloydsLogo from 'assets/logos/lloyds.svg?react';
import { formatTrialTimeLeft, trialHasExpired } from 'utils/instanceTrial';
import type { IInstanceStatus } from 'interfaces/instance';
import { TrialUpsellDescription } from './TrialUpsellDescription';
import { useEventTracker } from 'hooks/useEventTracker';
import { useLocationSettings } from 'hooks/useLocationSettings';
import { useInstanceCredits } from 'hooks/api/getters/useInstanceCredits/useInstanceCredits';
import {
    sumActiveOfferCents,
    filterUnredeemedCredits,
} from 'utils/instanceCredits';
import {
    EndedOffers,
    formatCredit,
    TrialUpsellOfferView,
} from './TrialUpsellOffer.tsx';
import { formatCurrency } from '../BillingInvoices/BillingInvoice/formatCurrency.ts';
import useLoading from 'hooks/useLoading';

const StyledContainer = styled('div')(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(1),
    maxWidth: theme.spacing(70),
    margin: 'auto',
    padding: theme.spacing(2, 0, 4),
}));

const StyledPlanCard = styled('div')(({ theme }) => ({
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: theme.shape.borderRadiusLarge,
    padding: theme.spacing(3),
    marginTop: theme.spacing(2.5),
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(1.5),
}));

const StyledPrice = styled('span')(({ theme }) => ({
    fontWeight: theme.typography.fontWeightBold,
    fontSize: theme.fontSizes.largeHeader,
}));

const StyledBulletList = styled('ul')(({ theme }) => ({
    listStyle: 'none',
    margin: 0,
    padding: 0,
    display: 'flex',
    flexWrap: 'wrap',
    gap: theme.spacing(1, 3),
}));

const StyledBulletItem = styled('li')(({ theme }) => ({
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
}));

const StyledCheck = styled(CheckIcon)(({ theme }) => ({
    color: theme.palette.primary.main,
    fontSize: '18px',
}));

const StyledTrustedBy = styled('div')(({ theme }) => ({
    marginTop: theme.spacing(3),
}));

const StyledLogoList = styled('div')(({ theme }) => ({
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    marginTop: theme.spacing(0.75),
    padding: theme.spacing(0, 0.25),
    gap: theme.spacing(2),
    color: theme.palette.text.secondary,
}));

const StyledPricingLink = styled(Link)(({ theme }) => ({
    display: 'inline-flex',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: theme.spacing(0.5),
}));

const PricingLink = () => (
    <StyledPricingLink
        href='https://www.getunleash.io/pricing'
        target='_blank'
        rel='noreferrer'
        variant='body2'
    >
        View full pricing
        <OpenInNewIcon fontSize='inherit' />
    </StyledPricingLink>
);

const getTrialHeading = (instanceStatus?: IInstanceStatus) => {
    if (trialHasExpired(instanceStatus)) {
        return 'Upgrade to continue using Unleash';
    }
    if (instanceStatus?.trialExpiry) {
        return `Your trial ends in ${formatTrialTimeLeft(instanceStatus.trialExpiry)}`;
    }
    return '14 day free trial';
};

export const TrialUpsell = () => {
    const { hasAccess } = useContext(AccessContext);
    const { instancePrices } = useInstancePrices();
    const { instanceStatus } = useInstanceStatus();
    const { trackEvent } = useEventTracker();
    const { locationSettings } = useLocationSettings();
    const isAdmin = hasAccess(ADMIN);
    const { credits, loading: creditsLoading } = useInstanceCredits();
    const loadingRef = useLoading(creditsLoading);
    const offers = filterUnredeemedCredits(credits);
    const activeCents = sumActiveOfferCents(offers);
    const hasActiveCredit = activeCents > 0;

    const onUpgrade = () => {
        trackEvent('upgrade-trial-billing-page', {
            props: {
                eventType: 'upgrade_click',
            },
        });
        window.location.assign(formatApiPath('api/admin/invoices/checkout'));
    };

    const seatPrice = instancePrices.payg.seat;

    return (
        <StyledContainer ref={loadingRef} aria-busy={creditsLoading}>
            <Typography variant='h2'>
                {getTrialHeading(instanceStatus)}
            </Typography>
            <TrialUpsellDescription />
            {isAdmin ? (
                <StyledPlanCard data-loading>
                    <TrialUpsellOfferView
                        credits={offers}
                        locale={locationSettings.locale}
                    />
                    <Typography>
                        <StyledPrice>
                            {formatCurrency(seatPrice, 'USD')}
                        </StyledPrice>{' '}
                        per user billed monthly
                    </Typography>
                    <StyledBulletList>
                        <StyledBulletItem>
                            <StyledCheck />
                            {hasActiveCredit
                                ? 'Add a card to claim your credit'
                                : 'Pay by credit card'}
                        </StyledBulletItem>
                        <StyledBulletItem>
                            <StyledCheck />
                            Cancel anytime
                        </StyledBulletItem>
                    </StyledBulletList>
                    <Button
                        variant='contained'
                        fullWidth
                        onClick={onUpgrade}
                        sx={{ mt: 1 }}
                    >
                        {hasActiveCredit
                            ? `Claim ${formatCredit(activeCents)} credit`
                            : 'Upgrade now'}
                    </Button>
                    <PricingLink />
                    <EndedOffers credits={offers} />
                </StyledPlanCard>
            ) : (
                <>
                    <Alert severity='info' sx={{ mt: 2.5 }}>
                        Contact your account admin to request an upgrade.
                    </Alert>
                    <PricingLink />
                </>
            )}
            <StyledTrustedBy>
                <Typography variant='body2' color='text.secondary'>
                    Trusted by enterprises like
                </Typography>
                <StyledLogoList>
                    <LenovoLogo />
                    <DockerLogo />
                    <VisaLogo />
                    <SamsungLogo />
                    <LloydsLogo />
                </StyledLogoList>
            </StyledTrustedBy>
        </StyledContainer>
    );
};
