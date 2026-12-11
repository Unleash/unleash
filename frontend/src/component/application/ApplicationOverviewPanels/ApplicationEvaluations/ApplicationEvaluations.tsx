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
import { HelpIcon } from 'component/common/HelpIcon/HelpIcon';
import { prettifyLargeNumber } from 'component/common/PrettifyLargeNumber/formatLargeNumber';
import { useApplicationEvaluations } from 'hooks/api/getters/useApplicationEvaluations/useApplicationEvaluations';
import { useLocationSettings } from 'hooks/useLocationSettings';
import { useUiFlag } from 'hooks/useUiFlag';
import { formatDateYMD, formatDateYMDHM } from 'utils/formatDate';
import { formatUnknownError } from 'utils/formatUnknownError';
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

const StyledTitle = styled('div')(({ theme }) => ({
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(0.5),
}));

const StyledMessage = styled('div')(({ theme }) => ({
    padding: theme.spacing(2, 3),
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
}

export const ApplicationEvaluations = ({
    appName,
}: IApplicationEvaluationsProps) => {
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
    const { total, series } = useMemo(
        () => buildApplicationEvaluations(evaluations, hoursBack),
        [evaluations, hoursBack],
    );
    return (
        <StyledPanel aria-labelledby={titleId}>
            <StyledHeader>
                <StyledTitle>
                    <Typography variant='h3' id={titleId}>
                        Flag evaluations
                    </Typography>
                    <HelpIcon
                        size='16px'
                        tooltip='Evaluations reported with a linked token always count toward this application. Others are matched by the appName the SDK sends.'
                    />
                </StyledTitle>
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
                <StyledSeries>
                    <StyledTotal>
                        <strong>{formatCount(total)}</strong> evaluations ·{' '}
                        {range.label} · all environments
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
            ) : null}
        </StyledPanel>
    );
};
