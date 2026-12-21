import type { InstanceCredit } from 'interfaces/instance';

export const isActiveCampaign = ({ campaign }: InstanceCredit) =>
    campaign.offerStatus === 'active';

export const filterUnredeemedCredits = (credits: InstanceCredit[]) =>
    credits.filter(
        ({ status }) => status === 'attached' || status === 'granted',
    );

export const sumActiveOfferCents = (credits: InstanceCredit[]) =>
    credits
        .filter(isActiveCampaign)
        .reduce((sum, { amountCents }) => sum + amountCents, 0);
