import type { Story, StoryMeta } from 'component/stories/types';
import type { InstanceCredit } from 'interfaces/instance';
import { EndedOffers, TrialUpsellOfferView } from './TrialUpsellOffer.tsx';

export const meta: StoryMeta = {
    title: 'Billing / TrialUpsellOffer',
    background: 'paper',
};

const credit = (
    code: string,
    name: string,
    amountCents: number,
    offerStatus: 'active' | 'ended',
    daysLeft = 14,
): InstanceCredit => ({
    source: 'campaign',
    status: 'attached',
    amountCents,
    usedCents: 0,
    campaign: {
        code,
        name,
        redeemableUntil: new Date(
            Date.now() + daysLeft * 24 * 60 * 60 * 1000,
        ).toISOString(),
        creditValidMonths: 3,
        offerStatus,
    },
});

const Offers = ({ credits }: { credits: InstanceCredit[] }) => (
    <>
        <TrialUpsellOfferView credits={credits} locale='en-US' />
        <EndedOffers credits={credits} />
    </>
);

export const OneActiveOffer: Story = () => (
    <Offers
        credits={[credit('LENNY1K', "Lenny's Newsletter", 100000, 'active')]}
    />
);

export const ActiveAndEndedOffers: Story = () => (
    <Offers
        credits={[
            credit('LENNY1K', "Lenny's Newsletter", 100000, 'active'),
            credit('SPRING', 'Spring promo', 50000, 'active', 180),
            credit('LAUNCH', 'Launch week', 25000, 'ended'),
        ]}
    />
);

export const AllOffersEnded: Story = () => (
    <Offers credits={[credit('LAUNCH', 'Launch week', 25000, 'ended')]} />
);
