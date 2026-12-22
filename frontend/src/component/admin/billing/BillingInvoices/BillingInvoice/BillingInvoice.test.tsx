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
    overrides: Partial<DetailedInvoicesSchemaInvoicesItem>,
    paygCredits = true,
) => {
    testServerRoute(server, '/api/admin/ui-config', {
        flags: { paygCredits },
    });
    render(
        <>
            <FlagState />
            <BillingInvoice {...invoice} {...overrides} defaultExpanded />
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

test.each([
    ['a zero tax amount', { taxAmount: 0 }, 'Tax'],
    ['a missing tax amount', { taxAmount: undefined }, 'Tax'],
    [
        'reverse charge',
        { taxAmount: 0, taxStatus: 'reverse' as const },
        'Tax (reverse charge)',
    ],
    [
        'an exempt customer',
        { taxAmount: 0, taxStatus: 'exempt' as const },
        'Tax (exempt)',
    ],
    [
        'an estimate under reverse charge',
        {
            status: 'estimate',
            taxPercentage: 0,
            taxStatus: 'reverse' as const,
        },
        'Tax (reverse charge)',
    ],
])('shows a tax row with an amount for %s', async (_, overrides, label) => {
    await renderInvoice(overrides);

    expect(screen.getByText(label).nextElementSibling).toHaveTextContent(
        /^\$0$/,
    );
});

test.each([
    ['2025-06-15T12:00:00.000Z', /^June 15, 2025$/],
    ['2026-06-15T12:00:00.000Z', /^June 15, 2026$/],
    ['2027-06-15T12:00:00.000Z', /^June 15, 2027$/],
])('shows the year in the title of an invoice from %s', async (invoiceDate, title) => {
    await renderInvoice({ invoiceDate });

    expect(screen.getByText(title)).toBeInTheDocument();
});
