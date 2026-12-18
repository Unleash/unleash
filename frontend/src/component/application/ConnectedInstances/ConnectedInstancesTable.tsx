import type { Table as TableType } from '@tanstack/react-table';
import { PaginatedTable, TablePlaceholder } from 'component/common/Table';
import { SearchHighlightProvider } from 'component/common/Table/SearchHighlightContext/SearchHighlightContext';

type ConnectedInstancesTableProps<T> = {
    loading: boolean;
    table: TableType<T>;
    query: string;
};

export const ConnectedInstancesTable = <T extends object>({
    loading,
    table,
    query,
}: ConnectedInstancesTableProps<T>) => {
    const total = table.getPrePaginationRowModel().rows.length;
    return (
        <>
            <SearchHighlightProvider value={query}>
                <PaginatedTable tableInstance={table} totalItems={total} />
            </SearchHighlightProvider>
            {total === 0 && !loading ? (
                <TablePlaceholder>
                    {query ? (
                        <p>No instances found matching &ldquo;{query}&rdquo;</p>
                    ) : (
                        <p>
                            There's no data for any connected instances to
                            display. Have you configured your clients correctly?
                        </p>
                    )}
                </TablePlaceholder>
            ) : null}
        </>
    );
};
