import { expect, test } from 'vitest';
import { screen } from '@testing-library/react';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import type { DetailedInvoicesSchemaInvoicesItem } from 'openapi';
import { useUiFlag } from 'hooks/useUiFlag';
import { BillingInvoice } from './BillingInvoice.tsx';

const server = testServerSetup();

const invoice: DetailedInvoicesSchemaInvoicesItem = {
    invoiceDate: '2026-12-10T00:00:00.000Z',
    status: 'paid',
    currency: 'usd',
    subtotal: 375,
    taxAmount: 31.25,
    taxPercentage: 25,
    totalAmount: 156.25,
    mainLines: [],
    usageLines: [],
    monthText: 'November',
};

const FlagState = () => (
    <span>{useUiFlag('paygCredits') ? 'flag on' : 'flag off'}</span>
);

const renderInvoice = async (
    credit: Pick<DetailedInvoicesSchemaInvoicesItem, 'creditAmount'>,
    paygCredits = true,
) => {
    testServerRoute(server, '/api/admin/ui-config', {
        flags: { paygCredits },
    });
    render(
        <>
            <FlagState />
            <BillingInvoice {...invoice} {...credit} defaultExpanded />
        </>,
    );
    await screen.findByText(paygCredits ? 'flag on' : 'flag off');
};

const textOrder = (...labels: string[]) => {
    const text = document.body.textContent ?? '';
    return labels.map((label) => text.indexOf(label));
};

test('shows campaign credit between the subtotal and the tax', async () => {
    await renderInvoice({ creditAmount: 250 });

    expect(screen.getByText('−$250')).toBeInTheDocument();
    const order = textOrder('Sub total', 'Campaign credit', 'Tax', 'Total');
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
});

test.each([
    ['there is no campaign credit', {}, true],
    ['paygCredits is off', { creditAmount: 250 }, false],
])('shows no credit row when %s', async (_, credit, paygCredits) => {
    await renderInvoice(credit, paygCredits);

    expect(screen.getByText('Sub total')).toBeInTheDocument();
    expect(screen.queryByText(/Campaign credit/)).not.toBeInTheDocument();
});
