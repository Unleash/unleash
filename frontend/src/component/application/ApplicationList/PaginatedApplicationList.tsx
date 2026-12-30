import { useMemo, useState } from 'react';
import { displayApplicationName } from 'utils/displayApplicationName';
import { Avatar, Icon, Link, styled } from '@mui/material';
import { styles as themeStyles } from 'component/common';
import { PageContent } from 'component/common/PageContent/PageContent';
import { PageHeader } from 'component/common/PageHeader/PageHeader';
import useApplications from 'hooks/api/getters/useApplications/useApplications';
import { ConditionallyRender } from 'component/common/ConditionallyRender/ConditionallyRender';
import { Search } from 'component/common/Search/Search';
import { SearchHighlightProvider } from 'component/common/Table/SearchHighlightContext/SearchHighlightContext';
import { PaginatedTable } from 'component/common/Table';
import { IconCell } from 'component/common/Table/cells/IconCell/IconCell';
import { LinkCell } from 'component/common/Table/cells/LinkCell/LinkCell';
import { ApplicationUsageCell } from './ApplicationUsageCell/ApplicationUsageCell.tsx';
import { ApplicationEnvironmentsCell } from './ApplicationEnvironmentsCell/ApplicationEnvironmentsCell.tsx';
import { ApplicationProjectsCell } from './ApplicationProjectsCell/ApplicationProjectsCell.tsx';
import type { ApplicationSchema } from 'openapi';
import {
    encodeQueryParams,
    NumberParam,
    StringParam,
    withDefault,
} from 'use-query-params';
import { DEFAULT_PAGE_LIMIT } from 'hooks/api/getters/useProjectApplications/useProjectApplications';
import { usePersistentTableState } from 'hooks/usePersistentTableState';
import { createColumnHelper, useReactTable } from '@tanstack/react-table';
import { useTableState } from 'hooks/useTableState';
import useLoading from 'hooks/useLoading';
import { useUiFlag } from 'hooks/useUiFlag';
import PermissionButton from 'component/common/PermissionButton/PermissionButton';
import { UPDATE_APPLICATION } from 'component/providers/AccessProvider/permissions';
import { ApplicationNameCell } from './ApplicationNameCell/ApplicationNameCell.tsx';
import { CreateApplicationDialog } from './CreateApplicationDialog/CreateApplicationDialog.tsx';
import mapValues from 'lodash.mapvalues';

const InfoMessage = styled('div')(({ theme }) => ({
    textAlign: 'center',
    padding: theme.spacing(9, 0, 9, 0),
    minHeight: '150px',
}));

const StyledHeader = styled('div')(({ theme }) => ({
    '& small': {
        display: 'block',
        whiteSpace: 'normal',
        fontSize: theme.typography.body2.fontSize,
        color: theme.palette.text.secondary,
    },
}));

const renderNoResults = (
    query: string | null | undefined,
    applicationOverview: boolean,
) => {
    if (typeof query === 'string' && query.length > 0) {
        return renderNoMatchingSearch(query, applicationOverview);
    }
    if (applicationOverview) {
        return (
            <InfoMessage>
                No applications yet. An application appears here when an SDK
                connects with its app name, or you can create one first to set
                up its tokens.
                <br />
                <Link href='https://docs.getunleash.io/sdks/'>
                    Connect an SDK
                </Link>
            </InfoMessage>
        );
    }
    return (
        <InfoMessage>
            You don't have any connected applications. To connect your
            application to Unleash you will require a{' '}
            <Link href='https://docs.getunleash.io/sdks/'>Client SDK</Link>
            .
            <br />
            You can read more about how to use Unleash in your application in
            the{' '}
            <Link href='https://docs.getunleash.io/sdks/'>documentation.</Link>
        </InfoMessage>
    );
};

const renderNoMatchingSearch = (
    query: string,
    applicationOverview: boolean,
) => (
    <InfoMessage>
        No application found matching "{query}"
        {applicationOverview
            ? ". Names come from your SDK's appName setting."
            : null}
    </InfoMessage>
);

const columnHelper = createColumnHelper<ApplicationSchema>();

export const PaginatedApplicationList = () => {
    const applicationOverview = useUiFlag('applicationOverview');
    const [createDialogOpen, setCreateDialogOpen] = useState(false);
    const stateConfig = {
        offset: withDefault(NumberParam, 0),
        limit: withDefault(NumberParam, DEFAULT_PAGE_LIMIT),
        query: StringParam,
        sortBy: withDefault(StringParam, 'appName'),
        sortOrder: withDefault(StringParam, 'asc'),
    };
    const [tableState, setTableState] = usePersistentTableState(
        `applications-table`,
        stateConfig,
    );
    const {
        applications: data,
        total,
        loading,
    } = useApplications(
        mapValues(encodeQueryParams(stateConfig, tableState), (value) =>
            value ? `${value}` : undefined,
        ),
    );

    const columns = useMemo(
        () => [
            columnHelper.accessor('icon', {
                id: 'Icon',
                header: () => '',
                cell: ({
                    row: {
                        original: { icon },
                    },
                }: any) => (
                    <IconCell
                        icon={
                            <Avatar>
                                <Icon>{icon || 'apps'}</Icon>
                            </Avatar>
                        }
                    />
                ),
                enableSorting: false,
            }),
            columnHelper.accessor('appName', {
                header: 'Name',
                meta: { width: '50%' },
                cell: ({
                    row: {
                        original: { appName, description, linkedTokens },
                    },
                }: any) =>
                    applicationOverview ? (
                        <ApplicationNameCell
                            appName={appName}
                            description={description}
                            linkedTokens={linkedTokens}
                        />
                    ) : (
                        <LinkCell
                            title={displayApplicationName(appName)}
                            to={`/applications/${encodeURIComponent(appName)}`}
                            subtitle={description}
                        />
                    ),
            }),
            ...(applicationOverview
                ? [
                      columnHelper.accessor('connectedEnvironments', {
                          id: 'environments',
                          header: 'Environments',
                          enableSorting: false,
                          cell: ({ getValue, row: { original } }) => (
                              <ApplicationEnvironmentsCell
                                  appName={original.appName}
                                  environments={getValue()}
                              />
                          ),
                      }),
                      columnHelper.accessor('linkedTokens', {
                          id: 'projects',
                          header: 'Projects',
                          enableSorting: false,
                          cell: ({ getValue }) => (
                              <ApplicationProjectsCell
                                  linkedTokens={getValue()}
                              />
                          ),
                      }),
                  ]
                : [
                      columnHelper.accessor('usage', {
                          header: 'Project(environment)',
                          meta: { width: '50%' },
                          enableSorting: false,
                          cell: ({
                              row: { original },
                          }: {
                              row: { original: ApplicationSchema };
                          }) => <ApplicationUsageCell usage={original.usage} />,
                      }),
                  ]),
        ],
        [applicationOverview],
    );

    const table = useReactTable(
        useTableState({
            tableState,
            setTableState,
            options: { columns, data },
        }),
    );

    const { offset, limit, query, sortBy, sortOrder, ..._filterState } =
        tableState;

    const setSearchValue = (query = '') => {
        setTableState({ query });
    };

    const bodyLoadingRef = useLoading(loading);

    return (
        <>
            <PageContent
                bodyClass='no-padding'
                header={
                    <StyledHeader>
                        <PageHeader
                            title={`Applications (${total})`}
                            subtitle={
                                applicationOverview
                                    ? 'Every service that has connected to Unleash with an SDK, by the app name it reported. Create one to give it its own tokens.'
                                    : undefined
                            }
                            actions={
                                <>
                                    <Search
                                        initialValue={query || ''}
                                        onChange={setSearchValue}
                                    />
                                    {applicationOverview ? (
                                        <>
                                            <PageHeader.Divider />
                                            <PermissionButton
                                                permission={UPDATE_APPLICATION}
                                                onClick={() =>
                                                    setCreateDialogOpen(true)
                                                }
                                            >
                                                New application
                                            </PermissionButton>
                                        </>
                                    ) : null}
                                </>
                            }
                        />
                    </StyledHeader>
                }
            >
                <div className={themeStyles.fullwidth}>
                    <ConditionallyRender
                        condition={data.length > 0 || loading}
                        show={
                            <SearchHighlightProvider value={query || ''}>
                                <div ref={bodyLoadingRef}>
                                    <PaginatedTable
                                        tableInstance={table}
                                        totalItems={total}
                                    />
                                </div>
                            </SearchHighlightProvider>
                        }
                        elseShow={renderNoResults(query, applicationOverview)}
                    />
                </div>
            </PageContent>
            {createDialogOpen ? (
                <CreateApplicationDialog
                    onClose={() => setCreateDialogOpen(false)}
                />
            ) : null}
        </>
    );
};
