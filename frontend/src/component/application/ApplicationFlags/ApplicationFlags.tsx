import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import {
    Alert,
    Button,
    LinearProgress,
    styled,
    Typography,
} from '@mui/material';
import KeyboardArrowDownOutlined from '@mui/icons-material/KeyboardArrowDownOutlined';
import { createColumnHelper, useReactTable } from '@tanstack/react-table';
import { NumberParam, StringParam, withDefault } from 'use-query-params';
import { Badge } from 'component/common/Badge/Badge';
import { HelpIcon } from 'component/common/HelpIcon/HelpIcon';
import { PageContent } from 'component/common/PageContent/PageContent';
import { prettifyLargeNumber } from 'component/common/PrettifyLargeNumber/formatLargeNumber';
import { SelectPopover } from 'component/common/SelectPopover/SelectPopover';
import { PaginatedTable, TablePlaceholder } from 'component/common/Table';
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
import type { IEnvironment } from 'interfaces/environments';
import { capitalizeFirst } from 'utils/capitalizeFirst';
import { formatUnknownError } from 'utils/formatUnknownError';
import { DEFAULT_PAGE_LIMIT } from 'utils/paginationConfig';
import type {
    ApplicationEvaluationsSchema,
    ApplicationFlagsSchema,
} from 'openapi';
import { ALL_PROJECTS } from '../ApplicationOverviewPanels/buildApplicationEnvironments.ts';
import { isTokenExpired } from '../isTokenExpired.ts';

type Flag = ApplicationFlagsSchema['flags'][number];

const HOUR = 60 * 60 * 1000;

const formatCount = prettifyLargeNumber(1000, 1);

const stateConfig = {
    offset: withDefault(NumberParam, 0),
    limit: withDefault(NumberParam, DEFAULT_PAGE_LIMIT),
    sortBy: withDefault(StringParam, 'total'),
    sortOrder: withDefault(StringParam, 'desc'),
    environment: StringParam,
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

const StyledEvaluations = styled('div')(({ theme }) => ({
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1.5),
    color: theme.palette.text.secondary,
    '& strong': {
        color: theme.palette.text.primary,
    },
}));

const StyledBar = styled(LinearProgress)(({ theme }) => ({
    flexShrink: 0,
    width: theme.spacing(12),
    borderRadius: theme.shape.borderRadius,
}));

const StyledMuted = styled('span')(({ theme }) => ({
    fontWeight: theme.typography.fontWeightRegular,
    color: theme.palette.text.secondary,
}));

// starts the first column under the page content's title
const StyledTable = styled('div')(({ theme }) => ({
    [theme.breakpoints.up('md')]: {
        '& th:first-of-type, & td:first-of-type': {
            paddingLeft: theme.spacing(2),
        },
    },
}));

const StyledTrigger = styled(Button)(({ theme }) => ({
    borderColor: theme.palette.divider,
    color: theme.palette.text.primary,
    fontWeight: theme.typography.fontWeightMedium,
}));

const StyledFootnote = styled(Typography)(({ theme }) => ({
    padding: theme.spacing(2, 4),
    borderTop: `1px solid ${theme.palette.divider}`,
    [theme.breakpoints.down('md')]: {
        padding: theme.spacing(2),
    },
}));

// the environments the application reported evaluations in, in their usual
// order, with how many
const evaluatedEnvironments = (
    evaluations: ApplicationEvaluationsSchema['evaluations'],
    environments: IEnvironment[],
) => {
    const counts = new Map<string, number>();
    for (const { environment, count } of evaluations) {
        counts.set(environment, (counts.get(environment) ?? 0) + count);
    }
    const known = new Map(environments.map((e) => [e.name, e]));
    const position = (name: string) =>
        known.get(name)?.sortOrder ?? Number.MAX_SAFE_INTEGER;

    return [...counts]
        .map(([name, count]) => ({ name, count, type: known.get(name)?.type }))
        .sort(
            (a, b) =>
                position(a.name) - position(b.name) ||
                a.name.localeCompare(b.name),
        );
};

// the data says in which hour, not when in that hour
const lastReported = (lastSeenAt: string) => {
    const hours = Math.floor((Date.now() - Date.parse(lastSeenAt)) / HOUR);
    return hours < 1
        ? 'Within the last hour'
        : `Within the last ${hours + 1} hours`;
};

const columnHelper = createColumnHelper<Flag>();

interface IFlagsTableProps {
    appName: string;
    environment: string;
    tableState: {
        offset: number;
        limit: number;
        sortBy: string;
        sortOrder: string;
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
    // a flag outside the linked tokens is only worth pointing out when this
    // environment has linked tokens, and when the viewer can see all of them
    const coverageKnown =
        linkedProjects.size > 0 &&
        !tokensError &&
        hiddenTokenTypes.length === 0;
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
                        <Badge>{flag.project}</Badge>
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
                meta: { width: '40%' },
            }),
            columnHelper.accessor(({ yes, no }) => yes + no, {
                id: 'total',
                header: () => (
                    <StyledHeaderCell>
                        Evaluations
                        <StyledMuted>· returned enabled</StyledMuted>
                        <HelpIcon
                            size='16px'
                            tooltip={`How often this application evaluated the flag in ${capitalizeFirst(environment)} in the last 24 hours, and how many of those evaluations returned enabled. These are evaluations, not users or requests, and not the flag's rollout percentage.`}
                        />
                    </StyledHeaderCell>
                ),
                cell: ({ row: { original: flag }, getValue }) => (
                    <TextCell>
                        <StyledEvaluations>
                            <StyledBar
                                aria-hidden
                                variant='determinate'
                                value={(flag.yes / getValue()) * 100}
                            />
                            <span>
                                <strong>{flag.yes.toLocaleString()}</strong> of{' '}
                                {getValue().toLocaleString()} enabled
                            </span>
                        </StyledEvaluations>
                    </TextCell>
                ),
                meta: { width: '35%' },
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
            <StyledTable ref={bodyLoadingRef}>
                <PaginatedTable tableInstance={table} totalItems={total} />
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
                    <TablePlaceholder>No flags to show.</TablePlaceholder>
                </StyledMessage>
            ) : null}
            {!loading && !error ? (
                <StyledFootnote variant='body2' color='text.secondary'>
                    Only flags in projects you can access are shown.
                </StyledFootnote>
            ) : null}
        </>
    );
};

const environmentLabel = ({ name, count }: { name: string; count: number }) =>
    `${capitalizeFirst(name)} · ${formatCount(count)} ${count === 1 ? 'evaluation' : 'evaluations'}`;

interface IEnvironmentSelectProps {
    value: { name: string; count: number };
    environments: { name: string; count: number }[];
    onChange: (environment: string) => void;
}

const EnvironmentSelect = ({
    value,
    environments,
    onChange,
}: IEnvironmentSelectProps) => {
    const [anchorEl, setAnchorEl] = useState<HTMLButtonElement | null>(null);

    return (
        <>
            <StyledTrigger
                type='button'
                variant='outlined'
                color='inherit'
                endIcon={<KeyboardArrowDownOutlined />}
                aria-label='Environment'
                onClick={(event) => setAnchorEl(event.currentTarget)}
            >
                {environmentLabel(value)}
            </StyledTrigger>
            <SelectPopover
                open={Boolean(anchorEl)}
                anchorEl={anchorEl}
                onClose={() => setAnchorEl(null)}
                options={environments.map((environment) => ({
                    value: environment.name,
                    label: environmentLabel(environment),
                }))}
                selected={value.name}
                onChange={onChange}
                searchPlaceholderText='Search environments'
                horizontalAlign='right'
            />
        </>
    );
};

export const ApplicationFlags = () => {
    const appName = useRequiredPathParam('name');
    const [tableState, setTableState] = usePersistentTableState(
        `application-flags-table-${appName}`,
        stateConfig,
    );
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
    const environment =
        environments.find((e) => e.name === tableState.environment) ??
        environments.find((e) => e.type === 'production') ??
        environments[0];

    return (
        <PageContent
            disableLoading
            bodyClass='no-padding'
            header={
                <StyledHeader>
                    <StyledHeaderText>
                        <Typography variant='h2'>Evaluated flags</Typography>
                        <Typography color='text.secondary'>
                            Flags this application's SDKs reported evaluating in
                            the last 24 hours. Flags not listed may still be in
                            use.
                        </Typography>
                    </StyledHeaderText>
                    {environments.length > 1 ? (
                        <EnvironmentSelect
                            value={environment}
                            environments={environments}
                            onChange={(value) =>
                                setTableState({ environment: value, offset: 0 })
                            }
                        />
                    ) : null}
                    {environments.length === 1 ? (
                        <Typography>
                            {environmentLabel(environments[0])}
                        </Typography>
                    ) : null}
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
