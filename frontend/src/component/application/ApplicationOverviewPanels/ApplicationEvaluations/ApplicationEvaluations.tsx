import { useId, useMemo } from 'react';
import {
    Alert,
    LinearProgress,
    styled,
    Typography,
    useTheme,
} from '@mui/material';
import { prettifyLargeNumber } from 'component/common/PrettifyLargeNumber/formatLargeNumber';
import { useApplicationEvaluations } from 'hooks/api/getters/useApplicationEvaluations/useApplicationEvaluations';
import { capitalizeFirst } from 'utils/capitalizeFirst';
import { formatUnknownError } from 'utils/formatUnknownError';
import type { IApplicationEnvironment } from '../buildApplicationEnvironments.ts';
import { buildApplicationEvaluations } from './buildApplicationEvaluations.ts';

const HOURS_BACK = 24;

const formatCount = prettifyLargeNumber(1000, 1);

const StyledPanel = styled('section')(({ theme }) => ({
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: theme.shape.borderRadiusLarge,
    backgroundColor: theme.palette.background.paper,
}));

const StyledHeader = styled('div')(({ theme }) => ({
    padding: theme.spacing(2, 3),
    borderBottom: `1px solid ${theme.palette.divider}`,
}));

const StyledMessage = styled('div')(({ theme }) => ({
    padding: theme.spacing(2, 3),
}));

const StyledTotal = styled('p')(({ theme }) => ({
    margin: 0,
    padding: theme.spacing(2, 3, 0),
    color: theme.palette.text.secondary,
    '& strong': {
        fontSize: theme.typography.h1.fontSize,
        color: theme.palette.text.primary,
    },
}));

const StyledEnvironments = styled('div')(({ theme }) => ({
    padding: theme.spacing(2, 3),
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
    const { evaluations, loading, error } = useApplicationEvaluations(
        appName,
        HOURS_BACK,
    );
    const { total, environments: counts } = useMemo(
        () => buildApplicationEvaluations(evaluations),
        [evaluations],
    );
    const linked = new Set(
        environments.filter((e) => e.linked).map((e) => e.name),
    );
    // by position, so a colour does not depend on the environment's rank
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
                        No flag evaluations in the last 24 hours. They show up
                        here once an SDK reports metrics for this application.
                    </Typography>
                </StyledMessage>
            ) : null}
            {total > 0 ? (
                <>
                    <StyledTotal>
                        <strong>{formatCount(total)}</strong> evaluations · last
                        24 hours · all environments
                    </StyledTotal>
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
