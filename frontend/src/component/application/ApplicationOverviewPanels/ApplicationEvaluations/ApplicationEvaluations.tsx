import { useId, useMemo, useState } from 'react';
import {
    Alert,
    alpha,
    LinearProgress,
    styled,
    ToggleButton,
    ToggleButtonGroup,
    Typography,
    useTheme,
} from '@mui/material';
import {
    CategoryScale,
    Chart as ChartJS,
    type ChartOptions,
    Filler,
    LinearScale,
    LineElement,
    PointElement,
    Tooltip,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import { prettifyLargeNumber } from 'component/common/PrettifyLargeNumber/formatLargeNumber';
import { useApplicationEvaluations } from 'hooks/api/getters/useApplicationEvaluations/useApplicationEvaluations';
import { useLocationSettings } from 'hooks/useLocationSettings';
import { useUiFlag } from 'hooks/useUiFlag';
import { capitalizeFirst } from 'utils/capitalizeFirst';
import { formatDateYMD, formatDateYMDHM } from 'utils/formatDate';
import { formatUnknownError } from 'utils/formatUnknownError';
import type { IApplicationEnvironment } from '../buildApplicationEnvironments.ts';
import {
    buildApplicationEvaluations,
    HOURLY_LIMIT,
    type IApplicationEvaluations,
} from './buildApplicationEvaluations.ts';

ChartJS.register(
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Filler,
    Tooltip,
);

const DAY = 24;
const ranges = [
    { hoursBack: DAY, button: '24 h', label: 'last 24 hours' },
    { hoursBack: 7 * DAY, button: '7 days', label: 'last 7 days' },
    { hoursBack: 30 * DAY, button: '30 days', label: 'last 30 days' },
];

const formatCount = prettifyLargeNumber(1000, 1);

const StyledPanel = styled('section')(({ theme }) => ({
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: theme.shape.borderRadiusLarge,
    backgroundColor: theme.palette.background.paper,
}));

const StyledHeader = styled('div')(({ theme }) => ({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: theme.spacing(2),
    padding: theme.spacing(2, 3),
    borderBottom: `1px solid ${theme.palette.divider}`,
}));

const StyledMessage = styled('div')(({ theme }) => ({
    padding: theme.spacing(2, 3),
}));

const StyledBody = styled('div')(({ theme }) => ({
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)',
    [theme.breakpoints.down('md')]: {
        gridTemplateColumns: 'minmax(0, 1fr)',
    },
}));

const StyledSeries = styled('div')(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(1),
    padding: theme.spacing(2, 3),
}));

const StyledTotal = styled('p')(({ theme }) => ({
    margin: 0,
    color: theme.palette.text.secondary,
    '& strong': {
        fontSize: theme.typography.h1.fontSize,
        color: theme.palette.text.primary,
    },
}));

const StyledChart = styled('div')(({ theme }) => ({
    height: theme.spacing(20),
}));

const StyledChartEnds = styled('div')(({ theme }) => ({
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: theme.fontSizes.smallBody,
    color: theme.palette.text.secondary,
}));

const StyledEnvironments = styled('div')(({ theme }) => ({
    padding: theme.spacing(2, 3),
    borderLeft: `1px solid ${theme.palette.divider}`,
    [theme.breakpoints.down('md')]: {
        borderLeft: 0,
        borderTop: `1px solid ${theme.palette.divider}`,
    },
    '& ul': {
        display: 'flex',
        flexDirection: 'column',
        gap: theme.spacing(2),
        margin: 0,
        padding: 0,
        listStyle: 'none',
    },
}));

const StyledEnvironmentCount = styled('div')(({ theme }) => ({
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
    '& strong': {
        flexGrow: 1,
        overflowWrap: 'anywhere',
    },
}));

const StyledDot = styled('span')(({ theme }) => ({
    flexShrink: 0,
    width: theme.spacing(1),
    height: theme.spacing(1),
    borderRadius: '50%',
}));

const StyledBar = styled('div')(({ theme }) => ({
    height: theme.spacing(0.75),
    margin: theme.spacing(0.75, 0),
    borderRadius: theme.shape.borderRadius,
    backgroundColor: theme.palette.divider,
    overflow: 'hidden',
    '& div': {
        height: '100%',
        borderRadius: 'inherit',
    },
}));

const StyledFooter = styled(Typography)(({ theme }) => ({
    padding: theme.spacing(1.5, 3),
    borderTop: `1px solid ${theme.palette.divider}`,
    backgroundColor: theme.palette.background.elevation1,
    borderBottomLeftRadius: theme.shape.borderRadiusLarge,
    borderBottomRightRadius: theme.shape.borderRadiusLarge,
}));

const chartOptions: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: { legend: { display: false } },
    scales: {
        x: { display: false },
        y: {
            beginAtZero: true,
            border: { display: false },
            ticks: {
                maxTicksLimit: 3,
                precision: 0,
                callback: (value) => formatCount(Number(value)),
            },
        },
    },
};

interface IEvaluationsChartProps {
    series: IApplicationEvaluations['series'];
    hourly: boolean;
    label: string;
}

const EvaluationsChart = ({
    series,
    hourly,
    label,
}: IEvaluationsChartProps) => {
    const theme = useTheme();
    const { locationSettings } = useLocationSettings();
    // a day is the server's day, which starts at midnight UTC
    const formatBucket = (timestamp: number) =>
        hourly
            ? formatDateYMDHM(timestamp, locationSettings.locale)
            : formatDateYMD(timestamp, locationSettings.locale, 'UTC');

    return (
        <Line
            aria-label={label}
            data={{
                labels: series.map(({ timestamp }) => formatBucket(timestamp)),
                datasets: [
                    {
                        label: 'Evaluations',
                        data: series.map(({ count }) => count),
                        borderColor: theme.palette.primary.main,
                        backgroundColor: alpha(theme.palette.primary.main, 0.1),
                        borderWidth: 2,
                        pointRadius: 0,
                        fill: true,
                    },
                ],
            }}
            options={chartOptions}
        />
    );
};

interface IApplicationEvaluationsProps {
    appName: string;
    environments: Pick<IApplicationEnvironment, 'name' | 'linked'>[];
    allTokensVisible: boolean;
}

export const ApplicationEvaluations = ({
    appName,
    environments,
    allTokensVisible,
}: IApplicationEvaluationsProps) => {
    const theme = useTheme();
    const titleId = useId();
    // days are only kept when this is on
    const daysAvailable = useUiFlag('extendedUsageMetrics');
    const [selectedHoursBack, setHoursBack] = useState(DAY);
    const hoursBack = daysAvailable ? selectedHoursBack : DAY;
    const range = ranges.find((r) => r.hoursBack === hoursBack) ?? ranges[0];
    const { evaluations, loading, error } = useApplicationEvaluations(
        appName,
        hoursBack,
    );
    const {
        total,
        series,
        environments: counts,
    } = useMemo(
        () => buildApplicationEvaluations(evaluations, hoursBack),
        [evaluations, hoursBack],
    );
    const linked = new Set(
        environments.filter((e) => e.linked).map((e) => e.name),
    );
    // by position, so an environment keeps its colour when the period changes
    const { series: palette } = theme.palette.charts;
    const colors = new Map(
        environments.map(({ name }, index) => [
            name,
            palette[index % palette.length],
        ]),
    );
    // without a visible linked token the environment may still have a hidden one
    const source = (environment: string) => {
        if (linked.has(environment)) {
            return ' · Has a linked token';
        }
        return allTokensVisible ? ' · Matched by appName' : '';
    };

    return (
        <StyledPanel aria-labelledby={titleId}>
            <StyledHeader>
                <Typography variant='h3' id={titleId}>
                    Flag evaluations
                </Typography>
                {daysAvailable ? (
                    <ToggleButtonGroup
                        color='primary'
                        size='small'
                        exclusive
                        aria-label='Period'
                        value={hoursBack}
                        onChange={(_, value) => {
                            if (value !== null) {
                                setHoursBack(value);
                            }
                        }}
                    >
                        {ranges.map((r) => (
                            <ToggleButton key={r.hoursBack} value={r.hoursBack}>
                                {r.button}
                            </ToggleButton>
                        ))}
                    </ToggleButtonGroup>
                ) : null}
            </StyledHeader>
            {error ? (
                <StyledMessage>
                    <Alert severity='error'>
                        Could not load the flag evaluations:{' '}
                        {formatUnknownError(error)}
                    </Alert>
                </StyledMessage>
            ) : null}
            {loading ? <LinearProgress /> : null}
            {!error && !loading && total === 0 ? (
                <StyledMessage>
                    <Typography>
                        No flag evaluations in the {range.label}. They show up
                        here once an SDK reports metrics for this application.
                    </Typography>
                </StyledMessage>
            ) : null}
            {total > 0 ? (
                <>
                    <StyledBody>
                        <StyledSeries>
                            <StyledTotal>
                                <strong>{formatCount(total)}</strong>{' '}
                                evaluations · {range.label} · all environments
                            </StyledTotal>
                            <StyledChart>
                                <EvaluationsChart
                                    series={series}
                                    hourly={hoursBack <= HOURLY_LIMIT}
                                    label={`Flag evaluations over the ${range.label}`}
                                />
                            </StyledChart>
                            <StyledChartEnds aria-hidden>
                                <span>{range.button} ago</span>
                                <span>Now</span>
                            </StyledChartEnds>
                        </StyledSeries>
                        <StyledEnvironments>
                            <Typography
                                variant='overline'
                                component='h4'
                                color='text.secondary'
                                gutterBottom
                            >
                                By environment
                            </Typography>
                            <ul>
                                {counts.map(({ name, count }) => {
                                    const color =
                                        colors.get(name) ??
                                        theme.palette.text.secondary;
                                    const share = (count / total) * 100;
                                    return (
                                        <li key={name}>
                                            <StyledEnvironmentCount>
                                                <StyledDot
                                                    aria-hidden
                                                    style={{
                                                        backgroundColor: color,
                                                    }}
                                                />
                                                <strong>
                                                    {capitalizeFirst(name)}
                                                </strong>
                                                {formatCount(count)}
                                            </StyledEnvironmentCount>
                                            <StyledBar aria-hidden>
                                                <div
                                                    style={{
                                                        width: `${Math.max(share, 1)}%`,
                                                        backgroundColor: color,
                                                    }}
                                                />
                                            </StyledBar>
                                            <Typography
                                                variant='body2'
                                                color='text.secondary'
                                            >
                                                {share < 1
                                                    ? '<1'
                                                    : Math.round(share)}
                                                %{source(name)}
                                            </Typography>
                                        </li>
                                    );
                                })}
                            </ul>
                        </StyledEnvironments>
                    </StyledBody>
                    <StyledFooter variant='body2' color='text.secondary'>
                        Evaluations reported with a linked token always count
                        toward this application. Others are matched by the
                        appName the SDK sends.
                    </StyledFooter>
                </>
            ) : null}
        </StyledPanel>
    );
};
