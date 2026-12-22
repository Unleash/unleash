import type { FC } from 'react';
import { styled } from '@mui/material';
import type { DetailedInvoicesSchemaInvoicesItem } from 'openapi';
import { useUiFlag } from 'hooks/useUiFlag';
import { formatCurrency } from '../formatCurrency.ts';
import { StyledAmountCell, StyledSubgrid } from '../BillingInvoice.styles.tsx';

const StyledTableFooter = styled(StyledSubgrid)(({ theme }) => ({
    gridColumn: '3 / -1',
    padding: theme.spacing(1, 1, 0, 0),
    gap: 0,
}));

const StyledTableFooterRow = styled('div')<{ last?: boolean }>(
    ({ theme, last }) => ({
        marginRight: theme.spacing(1),
        display: 'grid',
        gridColumn: '1 / -1',
        gridTemplateColumns: 'subgrid',
        ...(last
            ? { fontWeight: theme.typography.fontWeightBold }
            : { borderBottom: `1px solid ${theme.palette.divider}` }),
        padding: theme.spacing(1.25, 0),
    }),
);

const StyledTableFooterCell = styled('div')(({ theme }) => ({
    padding: theme.spacing(0, 0, 0, 0.5),
}));

type TaxStatus = DetailedInvoicesSchemaInvoicesItem['taxStatus'];

const getTaxLabel = (
    taxStatus: TaxStatus,
    status?: string,
    percentage?: number,
) => {
    if (taxStatus === 'reverse') return 'Tax (reverse charge)';
    if (taxStatus === 'exempt') return 'Tax (exempt)';
    if (status === 'estimate' && percentage !== undefined) {
        return `Tax (${percentage}%)`;
    }
    return 'Tax';
};

const TaxRow: FC<{
    value?: number;
    percentage?: number;
    taxStatus?: TaxStatus;
    currency?: string;
    status?: string;
}> = ({ value = 0, percentage, taxStatus, currency, status }) => (
    <>
        <StyledTableFooterCell>
            {getTaxLabel(taxStatus, status, percentage)}
        </StyledTableFooterCell>
        <StyledTableFooterCell>
            <StyledAmountCell>
                {formatCurrency(value, currency)}
            </StyledAmountCell>
        </StyledTableFooterCell>
    </>
);

type BillingInvoiceFooterProps = {
    subTotal?: number;
    creditAmount?: number;
    taxAmount?: number;
    taxPercentage?: number;
    taxStatus?: TaxStatus;
    totalAmount: number;
    currency?: string;
    status?: string;
};

export const BillingInvoiceFooter = ({
    subTotal,
    creditAmount,
    taxAmount,
    taxPercentage,
    taxStatus,
    totalAmount,
    currency,
    status,
}: BillingInvoiceFooterProps) => {
    const paygCredits = useUiFlag('paygCredits');

    return (
        <StyledTableFooter>
            <StyledTableFooterRow>
                <StyledTableFooterCell>Sub total</StyledTableFooterCell>
                <StyledTableFooterCell>
                    <StyledAmountCell>
                        {formatCurrency(subTotal || 0, currency)}
                    </StyledAmountCell>
                </StyledTableFooterCell>
            </StyledTableFooterRow>
            {paygCredits && creditAmount ? (
                <StyledTableFooterRow>
                    <StyledTableFooterCell>
                        Campaign credit
                    </StyledTableFooterCell>
                    <StyledTableFooterCell>
                        <StyledAmountCell>
                            {`−${formatCurrency(creditAmount, currency)}`}
                        </StyledAmountCell>
                    </StyledTableFooterCell>
                </StyledTableFooterRow>
            ) : null}
            <StyledTableFooterRow>
                <TaxRow
                    value={taxAmount}
                    percentage={taxPercentage}
                    taxStatus={taxStatus}
                    currency={currency}
                    status={status}
                />
            </StyledTableFooterRow>
            <StyledTableFooterRow last>
                <StyledTableFooterCell>Total</StyledTableFooterCell>
                <StyledTableFooterCell>
                    <StyledAmountCell>
                        {formatCurrency(totalAmount, currency)}
                    </StyledAmountCell>
                </StyledTableFooterCell>
            </StyledTableFooterRow>
        </StyledTableFooter>
    );
};
