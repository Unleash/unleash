import { useId, useMemo, useState } from 'react';
import {
    Alert,
    alpha,
    LinearProgress,
    Link,
    styled,
    Typography,
    useTheme,
} from '@mui/material';
import {
    BarElement,
    CategoryScale,
    Chart as ChartJS,
    type ChartOptions,
    LinearScale,
    Tooltip,
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
// the segmented chips the change request filters use
import { makeStyledChip } from 'component/changeRequest/ChangeRequests/ChangeRequestFilters/ChangeRequestFilters.styles';
import { Link as RouterLink } from 'react-router';
import { HelpIcon } from 'component/common/HelpIcon/HelpIcon';
import { prettifyLargeNumber } from 'component/common/PrettifyLargeNumber/formatLargeNumber';
import { useApplicationEvaluations } from 'hooks/api/getters/useApplicationEvaluations/useApplicationEvaluations';
import { useEnvironments } from 'hooks/api/getters/useEnvironments/useEnvironments';
import { useLocationSettings } from 'hooks/useLocationSettings';
import { useUiFlag } from 'hooks/useUiFlag';
import { capitalizeFirst } from 'utils/capitalizeFirst';
import { formatDateYMD, formatDateYMDHM } from 'utils/formatDate';
import { formatUnknownError } from 'utils/formatUnknownError';
import {
    EvaluatedEnvironmentSelect,
    evaluatedEnvironments,
    pickEnvironment,
} from '../../EvaluatedEnvironmentSelect/EvaluatedEnvironmentSelect.tsx';
import {
    buildApplicationEvaluations,
    HOURLY_LIMIT,
    type IApplicationEvaluations,
} from './buildApplicationEvaluations.ts';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip);

const DAY = 24;
const ranges = [
    { hoursBack: DAY, button: '24 h', label: 'last 24 hours' },
    { hoursBack: 2 * DAY, button: '48 h', label: 'last 48 hours' },
    { hoursBack: 7 * DAY, button: '7 days', label: 'last 7 days' },
    { hoursBack: 30 * DAY, button: '30 days', label: 'last 30 days' },
];

// the chips change what this panel shows
const PANEL_ID = 'application-flag-evaluations';

const StyledChip = makeStyledChip(PANEL_ID);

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

const StyledPeriod = styled('div')({
    display: 'flex',
    alignItems: 'center',
});

const StyledControls = styled('div')(({ theme }) => ({
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: theme.spacing(2),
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

const chartOptions: ChartOptions<'bar'> = {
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
        <Bar
            aria-label={label}
            data={{
                labels: series.map(({ timestamp }) => formatBucket(timestamp)),
                datasets: [
                    {
                        label: 'Evaluations',
                        data: series.map(({ count }) => count),
                        // the last hour or day is still filling up
                        backgroundColor: series.map((_, index) =>
                            index === series.length - 1
                                ? alpha(theme.palette.primary.main, 0.4)
                                : theme.palette.primary.main,
                        ),
                        borderRadius: 2,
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
    const availableRanges = daysAvailable
        ? ranges
        : ranges.filter((r) => r.hoursBack <= HOURLY_LIMIT);
    const [selectedHoursBack, setHoursBack] = useState(DAY);
    const range =
        availableRanges.find((r) => r.hoursBack === selectedHoursBack) ??
        ranges[0];
    const { hoursBack } = range;
    const {
        evaluations,
        loading: evaluationsLoading,
        error,
    } = useApplicationEvaluations(appName, hoursBack);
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
    const [pickedEnvironment, setPickedEnvironment] = useState<string>();
    const environment = pickEnvironment(environments, pickedEnvironment);
    // one environment at a time: adding them up says nothing about any of them
    const { total, series } = useMemo(
        () =>
            buildApplicationEvaluations(
                evaluations.filter((e) => e.environment === environment?.name),
                hoursBack,
            ),
        [evaluations, environment?.name, hoursBack],
    );
    return (
        <StyledPanel id={PANEL_ID} aria-labelledby={titleId}>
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
                <StyledControls>
                    <EvaluatedEnvironmentSelect
                        value={environment}
                        environments={environments}
                        onChange={setPickedEnvironment}
                    />
                    <StyledPeriod role='group' aria-label='Period'>
                        {availableRanges.map((r) => (
                            <StyledChip
                                key={r.hoursBack}
                                label={r.button}
                                aria-pressed={r.hoursBack === hoursBack}
                                data-selected={r.hoursBack === hoursBack}
                                onClick={() => setHoursBack(r.hoursBack)}
                            />
                        ))}
                    </StyledPeriod>
                </StyledControls>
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
            {environment && total > 0 ? (
                <StyledSeries>
                    <StyledTotal>
                        <strong>{formatCount(total)}</strong> evaluations ·{' '}
                        {range.label} · {capitalizeFirst(environment.name)}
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
            {/* the flags tab covers the last 24 hours only */}
            {environment && hoursBack === DAY ? (
                <StyledMessage>
                    <Link
                        component={RouterLink}
                        to={`/applications/${encodeURIComponent(appName)}/flags?environment=${encodeURIComponent(environment.name)}`}
                    >
                        See the flags evaluated in{' '}
                        {capitalizeFirst(environment.name)} in the last 24 hours
                    </Link>
                </StyledMessage>
            ) : null}
        </StyledPanel>
    );
};
