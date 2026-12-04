import { expect, test } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import { ADMIN } from 'component/providers/AccessProvider/permissions';
import { InstancePlan, InstanceState } from 'interfaces/instance';
import { InstanceStatus } from './InstanceStatus.tsx';

const server = testServerSetup();

const setup = ({
    state,
    subscriptionAccessEndsAt,
    flag = true,
}: {
    state: InstanceState;
    subscriptionAccessEndsAt?: string;
    flag?: boolean;
}) => {
    testServerRoute(server, '/api/admin/ui-config', {
        billing: 'pay-as-you-go',
        flags: { UNLEASH_CLOUD: true, subscriptionCancellation: flag },
    });
    testServerRoute(server, '/api/instance/status', {
        plan: InstancePlan.ENTERPRISE,
        billing: 'pay-as-you-go',
        state,
        subscriptionAccessEndsAt,
    });
};

test('shows a cancelled subscription to every user, with Resume for admins', async () => {
    setup({
        state: InstanceState.ACTIVE,
        subscriptionAccessEndsAt: '2026-12-05T00:00:00.000Z',
    });

    render(<InstanceStatus />, { permissions: [{ permission: ADMIN }] });

    expect(
        await screen.findByText(/Access ends on December 5, 2026/),
    ).toBeInTheDocument();
    expect(
        screen.getByRole('button', { name: 'Resume subscription' }),
    ).toBeInTheDocument();
});

test('shows when an ended subscription will be deleted, instead of the trial popup', async () => {
    setup({
        state: InstanceState.CHURNED,
        subscriptionAccessEndsAt: '2026-12-05T00:00:00.000Z',
    });

    render(<InstanceStatus />, { permissions: [{ permission: ADMIN }] });

    expect(
        await screen.findByText(/ended on December 5, 2026/),
    ).toBeInTheDocument();
    expect(
        screen.getByText(/deleted after December 19, 2026/),
    ).toBeInTheDocument();
    expect(
        screen.queryByText('Upgrade to continue using Unleash'),
    ).not.toBeInTheDocument();
});

test('lets admins reactivate an ended subscription through checkout', async () => {
    setup({
        state: InstanceState.CHURNED,
        subscriptionAccessEndsAt: '2026-12-05T00:00:00.000Z',
    });

    render(<InstanceStatus />, { permissions: [{ permission: ADMIN }] });

    expect(
        await screen.findByRole('link', { name: 'Reactivate subscription' }),
    ).toHaveAttribute('href', '/api/admin/invoices/checkout');
});

test('keeps the trial popup for churned instances while the flag is off', async () => {
    setup({
        state: InstanceState.CHURNED,
        subscriptionAccessEndsAt: '2026-12-05T00:00:00.000Z',
        flag: false,
    });

    render(<InstanceStatus />, { permissions: [{ permission: ADMIN }] });

    await waitFor(() =>
        expect(
            screen.getByText('Upgrade to continue using Unleash'),
        ).toBeInTheDocument(),
    );
    expect(screen.queryByText(/ended on December 5/)).not.toBeInTheDocument();
});
