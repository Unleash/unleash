import { beforeEach, expect, test, vi } from 'vitest';
import { render } from 'utils/testRenderer';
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

    expect(await screen.findByText(/^Your trial ends in/)).toBeInTheDocument();
});

test('shows trial upsell for pay-as-you-go trial with no invoices for users', async () => {
    render(<Billing />, { permissions: [{ permission: 'NONE' }] });

    expect(
        await screen.findByText(
            'Contact your account admin to request an upgrade.',
        ),
    ).toBeInTheDocument();
});

test('shows an attached campaign without offering code entry on Billing', async () => {
    testServerRoute(server, '/api/admin/ui-config', {
        billing: 'pay-as-you-go',
        flags: { UNLEASH_CLOUD: true, paygCredits: true },
    });
    const credit: InstanceCredit = {
        source: 'campaign',
        status: 'attached',
        amountCents: 50000,
        usedCents: 0,
        campaign: {
            code: 'FIRST',
            name: 'First campaign',
            redeemableUntil: addDays(new Date(), 7).toISOString(),
            creditValidMonths: 3,
            offerStatus: 'active',
        },
    };
    testServerRoute(server, '/api/instance/credits', {
        credits: [credit],
    });

    render(<Billing />, { permissions: [{ permission: 'ADMIN' }] });

    expect(
        await screen.findByText('You get $500 in credit'),
    ).toBeInTheDocument();
    expect(
        screen.queryByRole('textbox', { name: 'Campaign code' }),
    ).not.toBeInTheDocument();
    expect(
        screen.queryByRole('button', { name: 'Apply' }),
    ).not.toBeInTheDocument();
    expect(
        screen.getByRole('button', { name: 'Claim $500 credit' }),
    ).toBeEnabled();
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

    expect(await screen.findByText(/^Your trial ends in/)).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(message);
});
