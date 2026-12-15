import type { Table as TableType } from '@tanstack/react-table';
import { PaginatedTable, TablePlaceholder } from 'component/common/Table';

type ConnectedInstancesTableProps<T> = {
    loading: boolean;
    table: TableType<T>;
};

export const ConnectedInstancesTable = <T extends object>({
    loading,
    table,
}: ConnectedInstancesTableProps<T>) => {
    const total = table.getPrePaginationRowModel().rows.length;
    return (
        <>
            <PaginatedTable tableInstance={table} totalItems={total} />
            {total === 0 && !loading ? (
                <TablePlaceholder>
                    <p>
                        There's no data for any connected instances to display.
                        Have you configured your clients correctly?
                    </p>
                </TablePlaceholder>
            ) : null}
        </>
    );
};
