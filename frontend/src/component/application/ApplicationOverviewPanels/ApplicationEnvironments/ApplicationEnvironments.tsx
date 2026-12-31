import { useId, useMemo } from 'react';
import {
    Link,
    styled,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableRow,
    Tooltip,
    Typography,
} from '@mui/material';
import {
    createColumnHelper,
    flexRender,
    getCoreRowModel,
    useReactTable,
} from '@tanstack/react-table';
import LinkOutlined from '@mui/icons-material/LinkOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { Link as RouterLink } from 'react-router';
import { ScreenReaderOnly } from 'component/common/ScreenReaderOnly/ScreenReaderOnly';
import { prettifyLargeNumber } from 'component/common/PrettifyLargeNumber/formatLargeNumber';
import { TimeAgo } from 'component/common/TimeAgo/TimeAgo';
import { capitalizeFirst } from 'utils/capitalizeFirst';
import {
    LINKED_TOKEN_UNUSED,
    UNLINKED_TOKEN_COST,
} from '../../unlinkedToken.ts';
import { isTokenExpired } from '../../isTokenExpired.ts';
import { CreateApplicationTokenButton } from '../../ApplicationApiTokens/CreateApplicationTokenButton/CreateApplicationTokenButton.tsx';
import { pluralize } from '../../pluralize.ts';
import { useProjectName } from '../../useProjectName.ts';
import { ApplicationStatus } from '../ApplicationStatus/ApplicationStatus.tsx';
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
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: theme.spacing(2),
    padding: theme.spacing(2, 3),
    borderBottom: `1px solid ${theme.palette.divider}`,
}));

const StyledAction = styled('div')({
    marginLeft: 'auto',
});

const StyledCell = styled(TableCell)(({ theme }) => ({
    padding: theme.spacing(1.5, 3),
    whiteSpace: 'nowrap',
    '&&.MuiTableCell-head': {
        borderRadius: 0,
    },
}));

const StyledTokenNotice = styled('span')(({ theme }) => ({
    display: 'inline-flex',
    borderRadius: theme.shape.borderRadius,
    '&:focus-visible': {
        outline: `2px solid ${theme.palette.primary.main}`,
    },
}));

const StyledCellAction = styled('span')({
    '& button': {
        paddingLeft: 0,
        paddingRight: 0,
    },
});

const StyledName = styled('span')(({ theme }) => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: theme.spacing(1),
    fontWeight: theme.typography.fontWeightBold,
}));

// a colour per environment, by its place among all environments
const StyledDot = styled('span', {
    shouldForwardProp: (prop) => prop !== 'position',
})<{ position: number }>(({ theme, position }) => ({
    flexShrink: 0,
    width: theme.spacing(1),
    height: theme.spacing(1),
    borderRadius: '50%',
    backgroundColor:
        theme.palette.charts.series[
            position % theme.palette.charts.series.length
        ],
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

interface INamesProps {
    names: string[];
}

// the first name and how many more there are; hovering lists them all
const Names = ({ names }: INamesProps) =>
    names.length > 1 ? (
        <span title={names.join(', ')}>
            {names[0]} +{names.length - 1}
        </span>
    ) : (
        names[0]
    );

const ProjectNames = ({ ids }: { ids: string[] }) => {
    const projectName = useProjectName();

    return <Names names={ids.map(projectName)} />;
};

const tokenNotice = ({
    enabled,
    instanceCount,
    tokens,
}: Pick<IApplicationEnvironment, 'enabled' | 'instanceCount' | 'tokens'>) => {
    if (!enabled || instanceCount === 0) {
        return undefined;
    }
    if (tokens.length === 0) {
        return `Runs on a token that is not directly linked to this application. ${UNLINKED_TOKEN_COST}`;
    }
    const working = tokens.filter((token) => !isTokenExpired(token));
    return working.length > 0 && working.every((token) => !token.seenAt)
        ? LINKED_TOKEN_UNUSED
        : undefined;
};

const columnHelper = createColumnHelper<IApplicationEnvironment>();

interface IApplicationEnvironmentsProps {
    environments: IApplicationEnvironment[];
    observedProjects?: Map<string, string[]>;
    // false when the viewer can't read every token type, or the tokens failed to load
    allTokensVisible: boolean;
    // false when the evaluations failed to load
    evaluationsKnown: boolean;
    tokensPath: string;
    onCreateToken: (environment: string) => void;
}

export const ApplicationEnvironments = ({
    environments,
    observedProjects,
    allTokensVisible,
    evaluationsKnown,
    tokensPath,
    onCreateToken,
}: IApplicationEnvironmentsProps) => {
    const titleId = useId();
    const used = useMemo(
        () => environments.filter((e) => e.used),
        [environments],
    );
    const enabled = environments.filter((e) => e.enabled);
    // a new token most likely goes where the application has none yet
    const createTokenIn = enabled.find((e) => !e.used) ?? enabled[0];
    const columns = useMemo(
        () => [
            columnHelper.accessor('name', {
                header: 'Environment',
                cell: ({ getValue, row: { original: environment } }) => {
                    const notice = allTokensVisible
                        ? tokenNotice(environment)
                        : undefined;
                    return (
                        <StyledName>
                            <StyledDot
                                aria-hidden
                                position={environments.findIndex(
                                    (e) => e.name === getValue(),
                                )}
                            />
                            {capitalizeFirst(getValue())}
                            {notice ? (
                                <Tooltip arrow title={notice}>
                                    <StyledTokenNotice tabIndex={0} role='img'>
                                        <InfoOutlinedIcon
                                            aria-hidden
                                            color='info'
                                            fontSize='small'
                                        />
                                    </StyledTokenNotice>
                                </Tooltip>
                            ) : null}
                        </StyledName>
                    );
                },
            }),
            columnHelper.accessor('instanceCount', {
                header: 'Instances (24 h)',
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
                        <Names names={getValue()} />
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
                        <StyledCellAction>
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
                        </StyledCellAction>
                    ) : (
                        <None>No tokens</None>
                    );
                },
            }),
            columnHelper.accessor('linkedProjects', {
                header: 'Projects',
                cell: ({ getValue, row: { original: environment } }) => {
                    if (getValue().length === 0) {
                        if (!observedProjects) {
                            return null;
                        }
                        const observed =
                            observedProjects.get(environment.name) ?? [];
                        return observed.length > 0 ? (
                            <Typography component='span' color='text.secondary'>
                                Observed: <ProjectNames ids={observed} />
                            </Typography>
                        ) : (
                            <None>No projects</None>
                        );
                    }
                    return getValue().includes(ALL_PROJECTS) ? (
                        'All projects'
                    ) : (
                        <ProjectNames ids={getValue()} />
                    );
                },
            }),
            columnHelper.accessor('evaluations', {
                header: 'Evaluations (24 h)',
                cell: ({ getValue }) => {
                    if (!evaluationsKnown) {
                        return 'Unknown';
                    }
                    return getValue() > 0 ? (
                        formatCount(getValue())
                    ) : (
                        <None>No evaluations</None>
                    );
                },
            }),
        ],
        [
            environments,
            observedProjects,
            allTokensVisible,
            evaluationsKnown,
            tokensPath,
            onCreateToken,
        ],
    );
    const table = useReactTable({
        columns,
        data: used,
        getRowId: (environment) => environment.name,
        getCoreRowModel: getCoreRowModel(),
    });

    if (used.length === 0) {
        // without the evaluations, nothing can be said about the last 24 hours
        return evaluationsKnown ? (
            <StyledPanel aria-labelledby={titleId}>
                <StyledHeader>
                    <Typography variant='h3' id={titleId}>
                        Environments
                    </Typography>
                    <ApplicationStatus environments={environments} />
                </StyledHeader>
                <StyledEmpty>
                    <StyledEmptyIcon>
                        <LinkOutlined />
                    </StyledEmptyIcon>
                    <Typography variant='h2' component='h4'>
                        Connect this application to an environment
                    </Typography>
                    {allTokensVisible ? (
                        <StyledEmptyText color='text.secondary'>
                            Pick the environment it runs in. You get a token and
                            the setup code for your SDK, and the application
                            shows up here once it reports in.
                        </StyledEmptyText>
                    ) : null}
                    {allTokensVisible && createTokenIn ? (
                        <CreateApplicationTokenButton
                            onClick={() => onCreateToken(createTokenIn.name)}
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
        ) : null;
    }

    return (
        <StyledPanel aria-labelledby={titleId}>
            <StyledHeader>
                <Typography variant='h3' id={titleId}>
                    Environments
                </Typography>
                <ApplicationStatus environments={environments} />
                {createTokenIn ? (
                    <StyledAction>
                        <CreateApplicationTokenButton
                            variant='outlined'
                            onClick={() => onCreateToken(createTokenIn.name)}
                        >
                            Create token
                        </CreateApplicationTokenButton>
                    </StyledAction>
                ) : null}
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
        </StyledPanel>
    );
};
