import { useId, useMemo } from 'react';
import {
    Link,
    styled,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableRow,
    Typography,
} from '@mui/material';
import {
    createColumnHelper,
    flexRender,
    getCoreRowModel,
    useReactTable,
} from '@tanstack/react-table';
import LinkOutlined from '@mui/icons-material/LinkOutlined';
import { Link as RouterLink } from 'react-router';
import { Badge } from 'component/common/Badge/Badge';
import { ScreenReaderOnly } from 'component/common/ScreenReaderOnly/ScreenReaderOnly';
import { prettifyLargeNumber } from 'component/common/PrettifyLargeNumber/formatLargeNumber';
import { TimeAgo } from 'component/common/TimeAgo/TimeAgo';
import { capitalizeFirst } from 'utils/capitalizeFirst';
import { CreateApplicationTokenButton } from '../../ApplicationApiTokens/CreateApplicationTokenButton/CreateApplicationTokenButton.tsx';
import { pluralize } from '../../pluralize.ts';
import {
    ALL_PROJECTS,
    type IApplicationEnvironment,
} from '../buildApplicationEnvironments.ts';

const formatCount = prettifyLargeNumber(1000, 1);

const StyledPanel = styled('section')(({ theme }) => ({
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: theme.shape.borderRadiusLarge,
    backgroundColor: theme.palette.background.paper,
    overflowX: 'auto',
}));

const StyledHeader = styled('div')(({ theme }) => ({
    display: 'flex',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: theme.spacing(0.5, 2),
    padding: theme.spacing(2, 3),
    borderBottom: `1px solid ${theme.palette.divider}`,
}));

const StyledCell = styled(TableCell)(({ theme }) => ({
    padding: theme.spacing(1.5, 3),
    whiteSpace: 'nowrap',
}));

const StyledName = styled('span')(({ theme }) => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: theme.spacing(1.5),
    fontWeight: theme.typography.fontWeightBold,
}));

type Tone = 'warning' | 'info' | 'secondary';

const StyledDot = styled('span', {
    shouldForwardProp: (prop) => prop !== 'tone',
})<{ tone: Tone }>(({ theme, tone }) => ({
    width: theme.spacing(1),
    height: theme.spacing(1),
    borderRadius: '50%',
    flexShrink: 0,
    backgroundColor: theme.palette[tone].main,
}));

const environmentTone = (type?: string): Tone => {
    if (type === 'production') {
        return 'warning';
    }
    if (type === 'development') {
        return 'info';
    }
    return 'secondary';
};

const StyledUnused = styled('div')(({ theme }) => ({
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: theme.spacing(1),
    padding: theme.spacing(1, 3),
    color: theme.palette.text.secondary,
}));

const StyledEmpty = styled('div')(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: theme.spacing(2),
    padding: theme.spacing(7, 3),
    textAlign: 'center',
    // the shared button aligns itself to the start
    '& button': {
        alignSelf: 'center',
    },
}));

const StyledEmptyIcon = styled('div')(({ theme }) => ({
    display: 'flex',
    padding: theme.spacing(1.5),
    borderRadius: '50%',
    color: theme.palette.primary.main,
    backgroundColor: theme.palette.primary.container,
}));

const StyledEmptyText = styled(Typography)(({ theme }) => ({
    maxWidth: theme.spacing(60),
}));

const StyledSteps = styled('ol')(({ theme }) => ({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: theme.spacing(2),
    margin: theme.spacing(2, 0, 0),
    padding: 0,
    listStyle: 'none',
    color: theme.palette.text.secondary,
    fontSize: theme.fontSizes.smallBody,
    '& li': {
        display: 'flex',
        alignItems: 'center',
        gap: theme.spacing(1),
    },
    '& li:not(:last-of-type)::after': {
        content: '""',
        width: theme.spacing(4),
        height: '1px',
        backgroundColor: theme.palette.divider,
    },
}));

const StyledStepNumber = styled('span')(({ theme }) => ({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    width: theme.spacing(2.5),
    height: theme.spacing(2.5),
    borderRadius: '50%',
    border: `1px solid ${theme.palette.divider}`,
    fontSize: theme.fontSizes.smallerBody,
}));

const SETUP_STEPS = [
    'Choose environment',
    'Add the token to your SDK',
    'See it connect here',
];

interface INoneProps {
    children: string;
}

const None = ({ children }: INoneProps) => (
    <Typography component='span' color='text.secondary'>
        <span aria-hidden>—</span>
        <ScreenReaderOnly as='span'>{children}</ScreenReaderOnly>
    </Typography>
);

const isUsed = ({
    instanceCount,
    tokens,
    evaluations,
}: IApplicationEnvironment) =>
    instanceCount > 0 || tokens.length > 0 || evaluations > 0;

const projectsLabel = (projects: string[]) => {
    if (projects.includes(ALL_PROJECTS)) {
        return 'All projects';
    }
    return projects.length > 1
        ? `${projects[0]} +${projects.length - 1}`
        : projects[0];
};

const columnHelper = createColumnHelper<IApplicationEnvironment>();

interface IApplicationEnvironmentsProps {
    environments: IApplicationEnvironment[];
    // false when the viewer can't read every token type, or the tokens failed to load
    allTokensVisible: boolean;
    tokensPath: string;
    onCreateToken: (environment: string) => void;
}

export const ApplicationEnvironments = ({
    environments,
    allTokensVisible,
    tokensPath,
    onCreateToken,
}: IApplicationEnvironmentsProps) => {
    const titleId = useId();
    const used = useMemo(() => environments.filter(isUsed), [environments]);
    // with hidden tokens, an environment that looks unused may have one
    const unused = allTokensVisible
        ? environments.filter((e) => e.enabled && !isUsed(e))
        : [];
    const connected = used.filter((e) => e.instanceCount > 0);
    const instanceCount = connected.reduce(
        (sum, e) => sum + e.instanceCount,
        0,
    );
    const lastSeen = connected
        .map((e) => e.lastSeen)
        .filter((seen) => seen !== null)
        .sort()
        .at(-1);
    const columns = useMemo(
        () => [
            columnHelper.accessor('name', {
                header: 'Environment',
                cell: ({ getValue, row }) => (
                    <StyledName>
                        <StyledDot
                            aria-hidden
                            tone={environmentTone(row.original.type)}
                        />
                        {capitalizeFirst(getValue())}
                    </StyledName>
                ),
            }),
            columnHelper.accessor('instanceCount', {
                header: 'Instances',
                cell: ({ getValue }) =>
                    getValue() > 0 ? getValue() : <None>No instances</None>,
            }),
            columnHelper.accessor('lastSeen', {
                header: 'Last seen',
                cell: ({ getValue }) => {
                    const lastSeen = getValue();
                    return lastSeen ? (
                        <TimeAgo date={lastSeen} />
                    ) : (
                        <None>Not seen</None>
                    );
                },
            }),
            columnHelper.accessor('sdks', {
                header: 'SDK',
                cell: ({ getValue }) =>
                    getValue().length > 0 ? (
                        getValue().join(', ')
                    ) : (
                        <None>No SDK reported</None>
                    ),
            }),
            columnHelper.accessor('tokens', {
                header: 'Tokens',
                cell: ({ getValue, row: { original: environment } }) => {
                    if (getValue().length > 0) {
                        return (
                            <Link component={RouterLink} to={tokensPath}>
                                {pluralize(getValue().length, 'token')}
                                <ScreenReaderOnly as='span'>
                                    {' '}
                                    in {capitalizeFirst(environment.name)}
                                </ScreenReaderOnly>
                            </Link>
                        );
                    }
                    if (!allTokensVisible) {
                        return 'None shown';
                    }
                    return environment.enabled ? (
                        <CreateApplicationTokenButton
                            variant='text'
                            onClick={() => onCreateToken(environment.name)}
                        >
                            Create token
                            <ScreenReaderOnly as='span'>
                                {' '}
                                in {capitalizeFirst(environment.name)}
                            </ScreenReaderOnly>
                        </CreateApplicationTokenButton>
                    ) : (
                        <None>No tokens</None>
                    );
                },
            }),
            columnHelper.accessor(
                ({ linkedProjects, observedProjects }) => [
                    ...linkedProjects,
                    ...observedProjects,
                ],
                {
                    id: 'projects',
                    header: 'Projects',
                    cell: ({ getValue }) =>
                        getValue().length > 0 ? (
                            <span
                                title={
                                    getValue().length > 1
                                        ? getValue().join(', ')
                                        : undefined
                                }
                            >
                                {projectsLabel(getValue())}
                            </span>
                        ) : (
                            <None>No projects</None>
                        ),
                },
            ),
            columnHelper.accessor('evaluations', {
                header: 'Evaluations (24 h)',
                cell: ({ getValue }) =>
                    getValue() > 0 ? (
                        formatCount(getValue())
                    ) : (
                        <None>No evaluations</None>
                    ),
            }),
        ],
        [allTokensVisible, tokensPath, onCreateToken],
    );
    const table = useReactTable({
        columns,
        data: used,
        getRowId: (environment) => environment.name,
        getCoreRowModel: getCoreRowModel(),
    });

    if (used.length === 0 && allTokensVisible) {
        return (
            <StyledPanel aria-labelledby={titleId}>
                <StyledHeader>
                    <Typography variant='h3' id={titleId}>
                        Environments
                    </Typography>
                    <Badge>Not connected</Badge>
                </StyledHeader>
                <StyledEmpty>
                    <StyledEmptyIcon>
                        <LinkOutlined />
                    </StyledEmptyIcon>
                    <Typography variant='h2' component='h4'>
                        Connect this application to an environment
                    </Typography>
                    <StyledEmptyText color='text.secondary'>
                        Pick the environment it runs in. You get a token and the
                        setup code for your SDK, and the application shows up
                        here once it reports in.
                    </StyledEmptyText>
                    {unused.length > 0 ? (
                        <CreateApplicationTokenButton
                            onClick={() => onCreateToken(unused[0].name)}
                        >
                            Connect an environment
                        </CreateApplicationTokenButton>
                    ) : null}
                    <StyledSteps>
                        {SETUP_STEPS.map((step, index) => (
                            <li key={step}>
                                <StyledStepNumber aria-hidden>
                                    {index + 1}
                                </StyledStepNumber>
                                {step}
                            </li>
                        ))}
                    </StyledSteps>
                </StyledEmpty>
            </StyledPanel>
        );
    }

    return (
        <StyledPanel aria-labelledby={titleId}>
            <StyledHeader>
                <Typography variant='h3' id={titleId}>
                    Environments
                </Typography>
                <Typography color='text.secondary'>
                    {connected.length > 0 ? (
                        <>
                            Connected in{' '}
                            {pluralize(connected.length, 'environment')} ·{' '}
                            {pluralize(instanceCount, 'instance')}
                            {lastSeen ? (
                                <>
                                    {' · last seen '}
                                    <TimeAgo date={lastSeen} />
                                </>
                            ) : null}
                        </>
                    ) : (
                        'No instances reporting'
                    )}
                </Typography>
            </StyledHeader>
            <Table>
                <TableHead>
                    <TableRow>
                        {table.getFlatHeaders().map((header) => (
                            <StyledCell key={header.id}>
                                {flexRender(
                                    header.column.columnDef.header,
                                    header.getContext(),
                                )}
                            </StyledCell>
                        ))}
                    </TableRow>
                </TableHead>
                <TableBody>
                    {table.getRowModel().rows.map((row) => (
                        <TableRow key={row.id}>
                            {row.getVisibleCells().map((cell) => (
                                <StyledCell key={cell.id}>
                                    {flexRender(
                                        cell.column.columnDef.cell,
                                        cell.getContext(),
                                    )}
                                </StyledCell>
                            ))}
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
            {unused.length > 0 ? (
                <StyledUnused>
                    Not used in {pluralize(unused.length, 'other environment')}
                    <CreateApplicationTokenButton
                        variant='text'
                        onClick={() => onCreateToken(unused[0].name)}
                    >
                        Create token
                        <ScreenReaderOnly as='span'>
                            {' '}
                            in {capitalizeFirst(unused[0].name)}
                        </ScreenReaderOnly>
                    </CreateApplicationTokenButton>
                </StyledUnused>
            ) : null}
        </StyledPanel>
    );
};
