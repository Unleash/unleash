import { expect, test } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import { ADMIN } from 'component/providers/AccessProvider/permissions';
import {
    type InstanceCredit,
    InstancePlan,
    InstanceState,
} from 'interfaces/instance';
import { CreditBalance } from './CreditBalance.tsx';

const server = testServerSetup();

const credit = (
    status: InstanceCredit['status'],
    amountCents: number,
    usedCents: number,
): InstanceCredit => ({
    source: 'campaign',
    status,
    amountCents,
    usedCents,
    campaign: {
        code: 'LENNY1K',
        name: 'Lenny newsletter',
        redeemableUntil: '2026-12-31T23:59:59.999Z',
        creditValidMonths: 3,
        offerStatus: 'active',
    },
});

type Options = {
    state?: InstanceState;
    billing?: string;
    paygCredits?: boolean;
};

const renderWith = (
    credits: InstanceCredit[],
    {
        state = InstanceState.ACTIVE,
        billing = 'pay-as-you-go',
        paygCredits = true,
    }: Options = {},
) => {
    testServerRoute(server, '/api/admin/ui-config', {
        billing,
        flags: { UNLEASH_CLOUD: true, paygCredits },
    });
    testServerRoute(server, '/api/instance/status', {
        plan: InstancePlan.ENTERPRISE,
        state,
        billing,
    });
    testServerRoute(server, '/api/instance/credits', { credits });
    render(
        <>
            <CreditBalance />
            <span>rendered</span>
        </>,
        { permissions: [{ permission: ADMIN }] },
    );
};

test('sums what is left over all redeemed credits', async () => {
    renderWith([
        credit('redeemed', 100000, 37550),
        credit('redeemed', 50000, 0),
        credit('attached', 20000, 0),
        credit('expired', 30000, 10000),
    ]);

    const left = await screen.findByText('$1,124.50');
    expect(left.parentElement).toHaveTextContent('$1,124.50 of $1,500');
    expect(
        screen.getByText(/Your credit pays for your monthly invoices/),
    ).toBeInTheDocument();
});

test.each<InstanceCredit['status']>([
    'redeemed',
    'expired',
])('says that the card is charged once %s credit is used up', async (status) => {
    renderWith([credit(status, 100000, 100000)]);

    const left = await screen.findByText('$0');
    expect(left.parentElement).toHaveTextContent('$0 of $1,000');
    expect(
        screen.getByText(
            'You have used all your credit. We charge your card for new invoices.',
        ),
    ).toBeInTheDocument();
});

test('says that the card is charged once the last credit expires', async () => {
    renderWith([
        credit('expired', 100000, 37500),
        credit('expired', 50000, 50000),
    ]);

    expect(await screen.findByText('Credit expired')).toBeInTheDocument();
    expect(
        screen.getByText(
            'Your remaining $625 in credit has expired. We charge your card for new invoices.',
        ),
    ).toBeInTheDocument();
    expect(screen.queryByText('Credit left')).not.toBeInTheDocument();
});

test.each<[string, InstanceCredit[], Options]>([
    ['no credit is redeemed', [credit('granted', 100000, 0)], {}],
    [
        'the subscription has ended',
        [credit('redeemed', 100000, 0)],
        { state: InstanceState.CHURNED },
    ],
    [
        'the instance is not pay-as-you-go',
        [credit('redeemed', 100000, 0)],
        { billing: 'enterprise-consumption' },
    ],
    [
        'paygCredits is off',
        [credit('redeemed', 100000, 0)],
        { paygCredits: false },
    ],
])('is hidden when %s', async (_, credits, options) => {
    const requested = new Set<string>();
    server.events.on('response:mocked', ({ request }) => {
        requested.add(new URL(request.url).pathname);
    });
    renderWith(credits, options);

    await waitFor(() => {
        expect(requested).toContain('/api/admin/ui-config');
        expect(requested).toContain('/api/instance/status');
        if (options.paygCredits !== false)
            expect(requested).toContain('/api/instance/credits');
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText('Credit left')).not.toBeInTheDocument();
});
