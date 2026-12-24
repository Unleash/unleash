import { useMemo } from 'react';
import { Link } from 'react-router';
import {
    Alert,
    LinearProgress,
    styled,
    Tooltip,
    Typography,
} from '@mui/material';
import { createColumnHelper, useReactTable } from '@tanstack/react-table';
import { NumberParam, StringParam, withDefault } from 'use-query-params';
import { Badge } from 'component/common/Badge/Badge';
import { HelpIcon } from 'component/common/HelpIcon/HelpIcon';
import { useProjectName } from '../useProjectName.ts';
import { PageContent } from 'component/common/PageContent/PageContent';
import { PrettifyLargeNumber } from 'component/common/PrettifyLargeNumber/PrettifyLargeNumber';
import { Search } from 'component/common/Search/Search';
import { PaginatedTable, TablePlaceholder } from 'component/common/Table';
import { SearchHighlightProvider } from 'component/common/Table/SearchHighlightContext/SearchHighlightContext';
import { LinkCell } from 'component/common/Table/cells/LinkCell/LinkCell';
import { TextCell } from 'component/common/Table/cells/TextCell/TextCell';
import { useApplicationApiTokens } from 'hooks/api/getters/useApplicationApiTokens/useApplicationApiTokens';
import { useApplicationEvaluations } from 'hooks/api/getters/useApplicationEvaluations/useApplicationEvaluations';
import { useApplicationFlags } from 'hooks/api/getters/useApplicationFlags/useApplicationFlags';
import { useEnvironments } from 'hooks/api/getters/useEnvironments/useEnvironments';
import useLoading from 'hooks/useLoading';
import { usePersistentTableState } from 'hooks/usePersistentTableState';
import { useRequiredPathParam } from 'hooks/useRequiredPathParam';
import { useTableState } from 'hooks/useTableState';
import { capitalizeFirst } from 'utils/capitalizeFirst';
import { formatUnknownError } from 'utils/formatUnknownError';
import { DEFAULT_PAGE_LIMIT } from 'utils/paginationConfig';
import type { ApplicationFlagsSchema } from 'openapi';
import { ALL_PROJECTS } from '../ApplicationOverviewPanels/buildApplicationEnvironments.ts';
import {
    EvaluatedEnvironmentSelect,
    evaluatedEnvironments,
    pickEnvironment,
} from '../EvaluatedEnvironmentSelect/EvaluatedEnvironmentSelect.tsx';
import { isTokenExpired } from '../isTokenExpired.ts';

type Flag = ApplicationFlagsSchema['flags'][number];

const HOUR = 60 * 60 * 1000;

const stateConfig = {
    offset: withDefault(NumberParam, 0),
    limit: withDefault(NumberParam, DEFAULT_PAGE_LIMIT),
    sortBy: withDefault(StringParam, 'total'),
    sortOrder: withDefault(StringParam, 'desc'),
    environment: StringParam,
    query: StringParam,
};

const StyledHeader = styled('div')(({ theme }) => ({
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: theme.spacing(2),
    padding: theme.spacing(1, 0),
}));

const StyledHeaderText = styled('div')(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(1),
    maxWidth: theme.spacing(90),
}));

const StyledSubtext = styled(Typography)({
    display: 'flex',
    alignItems: 'center',
});

const StyledActions = styled('div')(({ theme }) => ({
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: theme.spacing(2),
}));

const StyledMessage = styled('div')(({ theme }) => ({
    padding: theme.spacing(2, 4, 4),
}));

const StyledFlag = styled('div')(({ theme }) => ({
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    columnGap: theme.spacing(1),
    paddingRight: theme.spacing(2),
}));

const StyledHeaderCell = styled('span')(({ theme }) => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: theme.spacing(0.5),
}));

const StyledEnabled = styled('div')(({ theme }) => ({
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1.5),
}));

// a text cell does not centre what it holds
const StyledCount = styled('div')(({ theme }) => ({
    padding: theme.spacing(1, 2),
    textAlign: 'center',
    fontWeight: theme.typography.fontWeightBold,
}));

const StyledBar = styled(LinearProgress)(({ theme }) => ({
    flexShrink: 0,
    width: theme.spacing(12),
    borderRadius: theme.shape.borderRadius,
}));

// starts the first column under the page content's title
const StyledTable = styled('div')(({ theme }) => ({
    '& th, & td:not(:first-of-type)': {
        whiteSpace: 'nowrap',
    },
    [theme.breakpoints.up('md')]: {
        '& th:first-of-type, & td:first-of-type': {
            paddingLeft: theme.spacing(2),
        },
    },
}));

const StyledNote = styled('div')(({ theme }) => ({
    marginTop: theme.spacing(2),
    padding: theme.spacing(0, 4, 2),
    [theme.breakpoints.down('md')]: {
        padding: theme.spacing(0, 2, 2),
    },
}));

// the data says in which hour, not when in that hour
const lastReported = (lastSeenAt: string) => {
    const hours = Math.floor((Date.now() - Date.parse(lastSeenAt)) / HOUR);
    return hours < 1
        ? 'Within the last hour'
        : `Within the last ${hours + 1} hours`;
};

// whole percent, without calling a few "none" or nearly all "all"
const formatEnabledShare = (yes: number, total: number) => {
    if (yes === 0) {
        return '0%';
    }
    if (yes === total) {
        return '100%';
    }
    const percent = Math.round((yes / total) * 100);
    if (percent < 1) {
        return '<1%';
    }
    return percent > 99 ? '>99%' : `${percent}%`;
};

const columnHelper = createColumnHelper<Flag>();

const ProjectCell = ({ id }: { id: string }) => {
    const projectName = useProjectName();

    return <LinkCell title={projectName(id)} to={`/projects/${id}`} />;
};

interface IFlagsTableProps {
    appName: string;
    environment: string;
    tableState: {
        offset: number;
        limit: number;
        sortBy: string;
        sortOrder: string;
        query?: string | null;
    };
    setTableState: (state: Record<string, unknown>) => void;
}

const FlagsTable = ({
    appName,
    environment,
    tableState,
    setTableState,
}: IFlagsTableProps) => {
    const { flags, total, loading, error } = useApplicationFlags(appName, {
        ...tableState,
        environment,
    });
    const {
        tokens,
        hiddenTokenTypes,
        loading: tokensLoading,
        error: tokensError,
    } = useApplicationApiTokens(appName);
    const linkedProjects = new Set(
        tokens
            .filter(
                (token) =>
                    !isTokenExpired(token) && token.environment === environment,
            )
            .flatMap((token) => token.projects),
    );
    const tokensKnown =
        !tokensLoading && !tokensError && hiddenTokenTypes.length === 0;
    // a flag outside the linked tokens is only worth pointing out when this
    // environment has linked tokens, and when the viewer can see all of them
    const coverageKnown = linkedProjects.size > 0 && tokensKnown;
    const noCoverage = tokensKnown && linkedProjects.size === 0;
    const coveredProjects = [...linkedProjects].sort().join(',');
    const tokensPath = `/applications/${encodeURIComponent(appName)}/tokens`;

    // biome-ignore lint/correctness/useExhaustiveDependencies: linkedProjects is a new set on every render; coveredProjects stands for it
    const columns = useMemo(
        () => [
            columnHelper.accessor('name', {
                header: 'Flag',
                cell: ({ row: { original: flag } }) => (
                    <StyledFlag>
                        <LinkCell
                            title={flag.name}
                            to={`/projects/${flag.project}/features/${flag.name}`}
                        />
                        {flag.archived ? <Badge>Archived</Badge> : null}
                        {flag.stale ? (
                            <Badge color='warning'>Stale</Badge>
                        ) : null}
                        {coverageKnown &&
                        !linkedProjects.has(ALL_PROJECTS) &&
                        !linkedProjects.has(flag.project) ? (
                            <Link to={tokensPath}>
                                <Badge color='warning'>
                                    Not covered by linked tokens
                                </Badge>
                            </Link>
                        ) : null}
                    </StyledFlag>
                ),
                meta: { width: '35%' },
            }),
            columnHelper.accessor('project', {
                header: 'Project',
                cell: ({ getValue }) => <ProjectCell id={getValue()} />,
                enableSorting: false,
            }),
            columnHelper.accessor(({ yes, no }) => yes + no, {
                id: 'total',
                header: 'Evaluations',
                cell: ({ getValue }) => (
                    <StyledCount>
                        <PrettifyLargeNumber value={getValue()} precision={1} />
                    </StyledCount>
                ),
                meta: { align: 'center' },
            }),
            columnHelper.display({
                id: 'enabled',
                header: () => (
                    <StyledHeaderCell>
                        Returned enabled
                        <HelpIcon
                            size='16px'
                            tooltip={`How many of this application's evaluations of the flag in ${capitalizeFirst(environment)} in the last 24 hours returned enabled. These are evaluations, not users or requests, and not the flag's rollout percentage.`}
                        />
                    </StyledHeaderCell>
                ),
                cell: ({ row: { original: flag } }) => {
                    const total = flag.yes + flag.no;
                    return (
                        <TextCell>
                            <Tooltip
                                arrow
                                describeChild
                                title={`${flag.yes.toLocaleString()} of ${total.toLocaleString()} evaluations returned enabled`}
                            >
                                <StyledEnabled>
                                    <StyledBar
                                        aria-hidden
                                        variant='determinate'
                                        value={
                                            total > 0
                                                ? (flag.yes / total) * 100
                                                : 0
                                        }
                                    />
                                    {formatEnabledShare(flag.yes, total)}
                                </StyledEnabled>
                            </Tooltip>
                        </TextCell>
                    );
                },
            }),
            columnHelper.accessor('lastSeenAt', {
                header: 'Last reported',
                cell: ({ getValue }) => (
                    <TextCell>{lastReported(getValue())}</TextCell>
                ),
            }),
        ],
        [coverageKnown, coveredProjects, tokensPath, environment],
    );
    const table = useReactTable(
        useTableState({
            tableState,
            setTableState,
            options: { columns, data: flags },
        }),
    );
    const bodyLoadingRef = useLoading(loading);

    return (
        <>
            {!loading && !error && flags.length > 0 && noCoverage ? (
                <StyledNote>
                    <Alert severity='warning'>
                        No active token is linked in{' '}
                        {capitalizeFirst(environment)}, so Unleash can't check
                        whether the token this application runs on covers these
                        flags.
                    </Alert>
                </StyledNote>
            ) : null}
            <StyledTable ref={bodyLoadingRef}>
                <SearchHighlightProvider value={tableState.query || ''}>
                    <PaginatedTable tableInstance={table} totalItems={total} />
                </SearchHighlightProvider>
            </StyledTable>
            {error ? (
                <StyledMessage>
                    <Alert severity='error'>
                        Could not load the flags: {formatUnknownError(error)}
                    </Alert>
                </StyledMessage>
            ) : null}
            {!loading && !error && flags.length === 0 ? (
                <StyledMessage>
                    <TablePlaceholder>
                        {tableState.query ? (
                            <>
                                No flags found matching &ldquo;
                                {tableState.query}
                                &rdquo;
                            </>
                        ) : (
                            'No flags to show.'
                        )}
                    </TablePlaceholder>
                </StyledMessage>
            ) : null}
        </>
    );
};

export const ApplicationFlags = () => {
    const appName = useRequiredPathParam('name');
    const [tableState, setTableState] = usePersistentTableState(
        `application-flags-table-${appName}`,
        stateConfig,
    );
    const setSearchValue = (query = '') => {
        setTableState({ query });
    };
    const {
        evaluations,
        loading: evaluationsLoading,
        error,
    } = useApplicationEvaluations(appName, 24);
    const { environments: knownEnvironments, loading: environmentsLoading } =
        useEnvironments();
    // which environment is production is not known before both have loaded
    const loading = evaluationsLoading || environmentsLoading;
    const environments = useMemo(
        () =>
            loading
                ? []
                : evaluatedEnvironments(evaluations, knownEnvironments),
        [loading, evaluations, knownEnvironments],
    );
    const environment = pickEnvironment(environments, tableState.environment);

    return (
        <PageContent
            disableLoading
            bodyClass='no-padding'
            header={
                <StyledHeader>
                    <StyledHeaderText>
                        <Typography variant='h2'>Evaluated flags</Typography>
                        <StyledSubtext color='text.secondary'>
                            Flags this application's SDKs evaluated in the last
                            24 hours.
                            <HelpIcon
                                size='16px'
                                tooltip="The list shows recent evaluations (last 24 hours). Some flags may not appear if they're evaluated less often or belong to projects you can't access."
                            />
                        </StyledSubtext>
                    </StyledHeaderText>
                    <StyledActions>
                        <Search
                            placeholder='Search by flag name'
                            initialValue={tableState.query || ''}
                            onChange={setSearchValue}
                        />
                        <EvaluatedEnvironmentSelect
                            value={environment}
                            environments={environments}
                            onChange={(value) =>
                                setTableState({ environment: value })
                            }
                        />
                    </StyledActions>
                </StyledHeader>
            }
        >
            {loading ? <LinearProgress /> : null}
            {error ? (
                <StyledMessage>
                    <Alert severity='error'>
                        Could not load the flag evaluations:{' '}
                        {formatUnknownError(error)}
                    </Alert>
                </StyledMessage>
            ) : null}
            {environment ? (
                <FlagsTable
                    appName={appName}
                    environment={environment.name}
                    tableState={tableState}
                    setTableState={setTableState}
                />
            ) : null}
            {!loading && !error && !environment ? (
                <StyledMessage>
                    <TablePlaceholder>
                        No flag evaluations in the last 24 hours. They show up
                        here once an SDK reports metrics for this application.
                    </TablePlaceholder>
                </StyledMessage>
            ) : null}
        </PageContent>
    );
};
