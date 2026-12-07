import { useMemo } from 'react';
import { Alert, LinearProgress, styled, Typography } from '@mui/material';
import { PageContent } from 'component/common/PageContent/PageContent';
import { prettifyLargeNumber } from 'component/common/PrettifyLargeNumber/formatLargeNumber';
import { TablePlaceholder } from 'component/common/Table';
import { useApplicationEvaluations } from 'hooks/api/getters/useApplicationEvaluations/useApplicationEvaluations';
import { useEnvironments } from 'hooks/api/getters/useEnvironments/useEnvironments';
import { useRequiredPathParam } from 'hooks/useRequiredPathParam';
import type { IEnvironment } from 'interfaces/environments';
import { capitalizeFirst } from 'utils/capitalizeFirst';
import { formatUnknownError } from 'utils/formatUnknownError';
import type { ApplicationEvaluationsSchema } from 'openapi';

const formatCount = prettifyLargeNumber(1000, 1);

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

const environmentLabel = ({ name, count }: { name: string; count: number }) =>
    `${capitalizeFirst(name)} · ${formatCount(count)} ${count === 1 ? 'evaluation' : 'evaluations'}`;

export const ApplicationFlags = () => {
    const appName = useRequiredPathParam('name');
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
        environments.find((e) => e.type === 'production') ?? environments[0];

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
                    {environment ? (
                        <Typography>{environmentLabel(environment)}</Typography>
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
