import { useMemo } from 'react';
import { DEFAULT_PAGE_LIMIT } from 'utils/paginationConfig';
import { HighlightCell } from 'component/common/Table/cells/HighlightCell/HighlightCell';
import {
    type ColumnDef,
    getCoreRowModel,
    getFilteredRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    useReactTable,
} from '@tanstack/react-table';
import { TimeAgoCell } from 'component/common/Table/cells/TimeAgoCell/TimeAgoCell';
import { Badge } from 'component/common/Badge/Badge';

type ConnectedInstancesTableData = {
    instanceId: string;
    ip: string;
    sdkVersion: string;
    lastSeen: string;
    outdated: boolean;
};

export const useConnectedInstancesTable = (
    instanceData: ConnectedInstancesTableData[],
    query: string,
) => {
    const initialState = useMemo(
        () => ({
            sorting: [{ id: 'lastSeen', desc: true }],
            pagination: { pageIndex: 0, pageSize: DEFAULT_PAGE_LIMIT },
        }),
        [],
    );

    const columns = useMemo<ColumnDef<ConnectedInstancesTableData, unknown>[]>(
        () => [
            {
                id: 'instanceId',
                header: 'Instances',
                accessorKey: 'instanceId',
                cell: HighlightCell,
                meta: { width: '45%' },
            },
            {
                id: 'sdkVersion',
                header: 'SDK',
                accessorKey: 'sdkVersion',
                cell: ({ row: { original: instance } }) => (
                    <HighlightCell
                        value={instance.sdkVersion}
                        afterTitle={
                            instance.outdated ? (
                                <>
                                    {' '}
                                    <Badge color='warning'>Outdated</Badge>
                                </>
                            ) : null
                        }
                    />
                ),
                meta: { width: '20%' },
            },
            {
                id: 'lastSeen',
                header: 'Last seen',
                accessorKey: 'lastSeen',
                cell: TimeAgoCell,
                enableGlobalFilter: false,
                meta: { width: '20%' },
            },
            {
                id: 'ip',
                header: 'IP',
                accessorKey: 'ip',
                cell: HighlightCell,
                meta: { width: '15%' },
            },
        ],
        [],
    );

    const table = useReactTable({
        columns,
        data: instanceData,
        initialState,
        state: { globalFilter: query },
        getCoreRowModel: getCoreRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        autoResetAll: false,
        enableSortingRemoval: false,
    });

    return { table, columns };
};
