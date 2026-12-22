import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { InstanceStatusBar } from 'component/common/InstanceStatus/InstanceStatusBar';
import {
    type InstanceCredit,
    InstancePlan,
    InstanceState,
} from 'interfaces/instance';
import { render } from 'utils/testRenderer';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ADMIN } from 'component/providers/AccessProvider/permissions';
import { addDays, subDays, subHours } from 'date-fns';
import { INSTANCE_STATUS_BAR_ID } from 'utils/testIds';
import * as instanceCreditsApi from 'hooks/api/getters/useInstanceCredits/useInstanceCredits';
import { UNKNOWN_INSTANCE_STATUS } from 'hooks/api/getters/useInstanceStatus/useInstanceStatus';
import { testServerRoute, testServerSetup } from 'utils/testServer';

const server = testServerSetup();

const mockSetDialogOpen = () => {};

beforeEach(() => {
    testServerRoute(server, '/api/admin/ui-config', {});
});

afterEach(() => vi.restoreAllMocks());

test('InstanceStatusBar should be hidden by default', async () => {
    render(
        <InstanceStatusBar
            instanceStatus={UNKNOWN_INSTANCE_STATUS}
            setDialogOpen={mockSetDialogOpen}
        />,
    );

    expect(
        screen.queryByTestId(INSTANCE_STATUS_BAR_ID),
    ).not.toBeInTheDocument();
});

test('InstanceStatusBar should be hidden when state is active', async () => {
    render(
        <InstanceStatusBar
            instanceStatus={{
                plan: InstancePlan.PRO,
                state: InstanceState.ACTIVE,
            }}
            setDialogOpen={mockSetDialogOpen}
        />,
    );

    expect(
        screen.queryByTestId(INSTANCE_STATUS_BAR_ID),
    ).not.toBeInTheDocument();
});

test('InstanceStatusBar should warn when the trial is far from expired', async () => {
    render(
        <InstanceStatusBar
            instanceStatus={{
                plan: InstancePlan.PRO,
                state: InstanceState.TRIAL,
                trialExpiry: addDays(new Date(), 15).toISOString(),
            }}
            setDialogOpen={mockSetDialogOpen}
        />,
    );

    expect(screen.getByTestId(INSTANCE_STATUS_BAR_ID)).toBeInTheDocument();
    expect(await screen.findByTestId(INSTANCE_STATUS_BAR_ID)).toMatchSnapshot();
});

test('InstanceStatusBar should warn when the trial is about to expire', async () => {
    render(
        <InstanceStatusBar
            instanceStatus={{
                plan: InstancePlan.PRO,
                state: InstanceState.TRIAL,
                trialExpiry: subHours(addDays(new Date(), 5), 1).toISOString(),
            }}
            setDialogOpen={mockSetDialogOpen}
        />,
    );

    expect(screen.getByTestId(INSTANCE_STATUS_BAR_ID)).toBeInTheDocument();
    expect(await screen.findByTestId(INSTANCE_STATUS_BAR_ID)).toMatchSnapshot();
});

test('InstanceStatusBar should warn when trialExpiry has passed', async () => {
    render(
        <InstanceStatusBar
            instanceStatus={{
                plan: InstancePlan.PRO,
                state: InstanceState.TRIAL,
                trialExpiry: subDays(new Date(), 1).toISOString(),
            }}
            setDialogOpen={mockSetDialogOpen}
        />,
    );

    expect(screen.getByTestId(INSTANCE_STATUS_BAR_ID)).toBeInTheDocument();
    expect(await screen.findByTestId(INSTANCE_STATUS_BAR_ID)).toMatchSnapshot();
});

test('InstanceStatusBar should warn when the trial has expired', async () => {
    render(
        <InstanceStatusBar
            instanceStatus={{
                plan: InstancePlan.PRO,
                state: InstanceState.EXPIRED,
            }}
            setDialogOpen={mockSetDialogOpen}
        />,
    );

    expect(screen.getByTestId(INSTANCE_STATUS_BAR_ID)).toBeInTheDocument();
    expect(await screen.findByTestId(INSTANCE_STATUS_BAR_ID)).toMatchSnapshot();
});

test('InstanceStatusBar should warn when the trial has expired for enterprise', async () => {
    render(
        <InstanceStatusBar
            instanceStatus={{
                plan: InstancePlan.ENTERPRISE,
                state: InstanceState.EXPIRED,
            }}
            setDialogOpen={mockSetDialogOpen}
        />,
    );

    expect(screen.getByTestId(INSTANCE_STATUS_BAR_ID)).toBeInTheDocument();
    expect(await screen.findByTestId(INSTANCE_STATUS_BAR_ID)).toMatchSnapshot();
});

test('InstanceStatusBar should warn for deletable trials', async () => {
    render(
        <InstanceStatusBar
            instanceStatus={{
                plan: InstancePlan.PRO,
                state: InstanceState.DELETABLE,
            }}
            setDialogOpen={mockSetDialogOpen}
        />,
    );

    expect(screen.getByTestId(INSTANCE_STATUS_BAR_ID)).toBeInTheDocument();
    expect(await screen.findByTestId(INSTANCE_STATUS_BAR_ID)).toMatchSnapshot();
});

const campaignCredit: InstanceCredit = {
    source: 'campaign',
    status: 'attached',
    amountCents: 100_000,
    usedCents: 0,
    campaign: {
        code: 'OFFER',
        name: 'Campaign offer',
        redeemableUntil: addDays(new Date(), 15).toISOString(),
        creditValidMonths: 3,
        offerStatus: 'active',
    },
};

const renderPaygTrial = () => {
    testServerRoute(server, '/api/admin/ui-config', {
        billing: 'pay-as-you-go',
        flags: { paygCredits: true },
    });
    render(
        <InstanceStatusBar
            instanceStatus={{
                plan: InstancePlan.ENTERPRISE,
                state: InstanceState.TRIAL,
                billing: 'pay-as-you-go',
                trialExpiry: addDays(new Date(), 5).toISOString(),
            }}
            setDialogOpen={mockSetDialogOpen}
        />,
        { permissions: [{ permission: ADMIN }] },
    );
};

test('a trial with an active campaign offer links directly to Billing', async () => {
    testServerRoute(server, '/api/instance/credits', {
        credits: [campaignCredit],
    });
    renderPaygTrial();

    const billing = await screen.findByRole('button', {
        name: 'Go to Billing',
    });
    expect(screen.getByTestId(INSTANCE_STATUS_BAR_ID)).toHaveTextContent(
        'Add a payment method at checkout to claim your campaign credit while spots last.',
    );
    expect(screen.getByTestId(INSTANCE_STATUS_BAR_ID)).toHaveTextContent(
        'left of your free Enterprise trial.',
    );

    await userEvent.click(billing);
    expect(window.location.pathname).toBe('/admin/billing');
});

test('a trial with an ended campaign keeps the usual upgrade button', async () => {
    vi.spyOn(instanceCreditsApi, 'useInstanceCredits').mockReturnValue({
        credits: [
            {
                ...campaignCredit,
                campaign: { ...campaignCredit.campaign, offerStatus: 'ended' },
            },
        ],
        loading: false,
    });
    renderPaygTrial();

    expect(
        await screen.findByRole('button', { name: 'Upgrade trial' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId(INSTANCE_STATUS_BAR_ID)).not.toHaveTextContent(
        'claim your campaign credit',
    );
});
