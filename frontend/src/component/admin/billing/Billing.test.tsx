import { beforeEach, expect, test, vi } from 'vitest';
import { render } from 'utils/testRenderer';
import userEvent from '@testing-library/user-event';
import { screen } from '@testing-library/react';
import { Billing } from './Billing';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import {
    type InstanceCredit,
    InstancePlan,
    InstanceState,
} from 'interfaces/instance';
import { addDays } from 'date-fns';

vi.mock(
    'hooks/api/getters/useInstanceStatus/useInstanceStatus',
    async (importOriginal) => {
        const mod =
            await importOriginal<
                typeof import('hooks/api/getters/useInstanceStatus/useInstanceStatus')
            >();
        return {
            ...mod,
            useInstanceStatus: () => ({
                ...mod.useInstanceStatus(),
                refresh: vi.fn().mockResolvedValue(undefined),
            }),
        };
    },
);

const server = testServerSetup();

beforeEach(() => {
    testServerRoute(server, '/api/admin/ui-config', {
        billing: 'pay-as-you-go',
        flags: { UNLEASH_CLOUD: true },
    });
    testServerRoute(server, '/api/instance/status', {
        plan: InstancePlan.PRO,
        state: InstanceState.TRIAL,
        billing: 'pay-as-you-go',
        trialExpiry: addDays(new Date(), 14).toISOString(),
    });
    testServerRoute(server, '/api/admin/invoices', { invoices: [] });
    testServerRoute(server, '/api/instance/prices', {});
});

test('shows trial upsell for pay-as-you-go trial with no invoices for admins', async () => {
    render(<Billing />, { permissions: [{ permission: 'ADMIN' }] });

    expect(await screen.findByText('14 day free trial')).toBeInTheDocument();
    expect(
        screen.queryByRole('textbox', { name: 'Campaign code' }),
    ).not.toBeInTheDocument();
});

test('hides campaign code entry for expired PAYG trials', async () => {
    testServerRoute(server, '/api/admin/ui-config', {
        billing: 'pay-as-you-go',
        flags: { UNLEASH_CLOUD: true, paygCredits: true },
    });
    testServerRoute(server, '/api/instance/status', {
        plan: InstancePlan.PRO,
        state: InstanceState.EXPIRED,
        billing: 'pay-as-you-go',
        trialExpiry: addDays(new Date(), -1).toISOString(),
    });
    testServerRoute(server, '/api/instance/credits', { credits: [] });

    render(<Billing />, { permissions: [{ permission: 'ADMIN' }] });

    expect(
        await screen.findByText('Upgrade to continue using Unleash'),
    ).toBeInTheDocument();
    expect(
        screen.queryByRole('textbox', { name: 'Campaign code' }),
    ).not.toBeInTheDocument();
});

test('shows trial upsell for pay-as-you-go trial with no invoices for users', async () => {
    render(<Billing />, { permissions: [{ permission: 'NONE' }] });

    expect(
        await screen.findByText(
            'Contact your account admin to request an upgrade.',
        ),
    ).toBeInTheDocument();
});

test('lets a PAYG trial admin add another campaign before checkout', async () => {
    testServerRoute(server, '/api/admin/ui-config', {
        billing: 'pay-as-you-go',
        flags: { UNLEASH_CLOUD: true, paygCredits: true },
    });
    const firstCredit: InstanceCredit = {
        source: 'campaign',
        status: 'attached',
        amountCents: 50000,
        usedCents: 0,
        campaign: {
            code: 'FIRST',
            name: 'First campaign',
            redeemableUntil: addDays(new Date(), 7).toISOString(),
            offerStatus: 'active',
        },
    };
    testServerRoute(server, '/api/instance/credits', {
        credits: [firstCredit],
    });
    const path = '/api/instance/credits/campaign';
    const duplicateCode = 'This campaign is already on the instance.';
    testServerRoute(
        server,
        path,
        { name: 'ConflictError', message: duplicateCode },
        'post',
        409,
    );
    render(<Billing />, { permissions: [{ permission: 'ADMIN' }] });

    const user = userEvent.setup();
    expect(
        await screen.findByText('From First campaign · code FIRST'),
    ).toBeInTheDocument();
    const input = screen.getByRole('textbox', { name: 'Campaign code' });
    await user.type(input, 'FIRST');
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    expect(await screen.findByText(duplicateCode)).toBeInTheDocument();
    expect(screen.getByText('You get $500 in credit')).toBeInTheDocument();

    const { requests } = testServerRoute(
        server,
        path,
        {
            credits: [
                firstCredit,
                {
                    ...firstCredit,
                    amountCents: 100000,
                    campaign: {
                        ...firstCredit.campaign,
                        code: 'LENNY1K',
                        name: 'Newsletter',
                    },
                },
            ],
        },
        'post',
    );
    await user.clear(input);
    await user.type(input, ' LENNY1K {Enter}');

    expect(
        await screen.findByText('You get $1,500 in credit'),
    ).toBeInTheDocument();
    expect(
        screen.getByText(/From Newsletter · code LENNY1K/),
    ).toBeInTheDocument();
    expect(requests).toEqual([{ code: 'LENNY1K' }]);
    expect(input).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Upgrade now' })).toBeEnabled();
});

test.each([
    [
        'in-progress',
        'Checkout is still being prepared. Please try again later.',
    ],
    [
        'already-completed',
        'Checkout already completed. Check your subscription before trying again.',
    ],
    ['failed', 'Could not open Checkout. Please try again.'],
])('explains the %s checkout failure on the billing page', async (error, message) => {
    render(<Billing />, {
        route: `/admin/billing?checkoutError=${error}`,
        permissions: [{ permission: 'ADMIN' }],
    });

    expect(await screen.findByText('14 day free trial')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(message);
});
