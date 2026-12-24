import { useMemo, useState } from 'react';
import { Alert, LinearProgress } from '@mui/material';
import { useApplicationApiTokens } from 'hooks/api/getters/useApplicationApiTokens/useApplicationApiTokens';
import { useApplicationEvaluations } from 'hooks/api/getters/useApplicationEvaluations/useApplicationEvaluations';
import { useEnvironments } from 'hooks/api/getters/useEnvironments/useEnvironments';
import { useObservedProjects } from 'hooks/api/getters/useObservedProjects/useObservedProjects';
import { useRequiredPathParam } from 'hooks/useRequiredPathParam';
import { capitalizeFirst } from 'utils/capitalizeFirst';
import { formatUnknownError } from 'utils/formatUnknownError';
import type { ApplicationOverviewSchema } from 'openapi';
import { evaluatedEnvironments } from '../EvaluatedEnvironmentSelect/EvaluatedEnvironmentSelect.tsx';
import { CreateTokenPanel } from '../ApplicationApiTokens/CreateTokenPanel/CreateTokenPanel.tsx';
import { ApplicationEnvironments } from './ApplicationEnvironments/ApplicationEnvironments.tsx';
import { ApplicationEvaluations } from './ApplicationEvaluations/ApplicationEvaluations.tsx';
import { buildApplicationEnvironments } from './buildApplicationEnvironments.ts';
import { buildCoverageNotices } from './buildCoverageNotices.ts';
import { useProjectName } from '../useProjectName.ts';
import { buildIssueNotices } from './buildIssueNotices.ts';
import { NeedsAttention } from '../NeedsAttention/NeedsAttention.tsx';
import { buildTokenNotices } from '../buildTokenNotices.ts';

const hiddenTokensNotice = (hiddenTokenTypes: string[], forbidden: boolean) => {
    if (forbidden) {
        return "Linked tokens are not shown: you don't have permission to read API tokens.";
    }
    if (hiddenTokenTypes.length > 0) {
        return `${capitalizeFirst(hiddenTokenTypes[0])} tokens are not shown: you don't have permission to read them.`;
    }
    return undefined;
};

interface IApplicationOverviewPanelsProps {
    overview: Pick<ApplicationOverviewSchema, 'environments' | 'issues'>;
}

export const ApplicationOverviewPanels = ({
    overview,
}: IApplicationOverviewPanelsProps) => {
    const name = useRequiredPathParam('name');
    const { tokens, loading, error, forbidden, hiddenTokenTypes } =
        useApplicationApiTokens(name);
    const {
        environments,
        loading: environmentsLoading,
        error: environmentsError,
    } = useEnvironments();
    // the same request as the chart's first one, so it is made once
    const {
        evaluations,
        loading: evaluationsLoading,
        error: evaluationsError,
    } = useApplicationEvaluations(name, 24);
    const {
        projectsByEnvironment: observedProjects,
        loading: observedLoading,
    } = useObservedProjects(
        name,
        overview.environments.map((environment) => environment.name),
    );
    const projectName = useProjectName();
    const [createTokenIn, setCreateTokenIn] = useState<string>();
    const applicationEnvironments = useMemo(
        () =>
            buildApplicationEnvironments({
                overview,
                tokens,
                environments,
                evaluations: new Map(
                    evaluatedEnvironments(evaluations, environments).map(
                        ({ name, count }) => [name, count],
                    ),
                ),
            }),
        [overview, tokens, environments, evaluations],
    );

    const allTokensVisible = !error && hiddenTokenTypes.length === 0;
    const notice = hiddenTokensNotice(hiddenTokenTypes, forbidden);
    const tokensPath = `/applications/${encodeURIComponent(name)}/tokens`;
    const tokenNotices = buildTokenNotices(
        applicationEnvironments,
        allTokensVisible,
    );
    const notices = [
        ...tokenNotices.map((text) => ({ text, to: tokensPath })),
        ...(allTokensVisible
            ? buildCoverageNotices(
                  applicationEnvironments,
                  observedProjects,
                  `/applications/${encodeURIComponent(name)}/flags`,
                  projectName,
              )
            : []),
        ...buildIssueNotices(
            overview,
            `/applications/${encodeURIComponent(name)}/instances`,
        ),
    ];

    return (
        <>
            {loading || environmentsLoading || evaluationsLoading ? (
                <LinearProgress />
            ) : (
                <>
                    {error ? (
                        <Alert severity='error'>
                            Could not load the API tokens:{' '}
                            {formatUnknownError(error)}
                        </Alert>
                    ) : null}
                    {environmentsError ? (
                        <Alert severity='error'>
                            Could not load the environments:{' '}
                            {formatUnknownError(environmentsError)}
                        </Alert>
                    ) : null}
                    {notice ? <Alert severity='info'>{notice}</Alert> : null}
                    {notices.length > 0 ? (
                        <NeedsAttention notices={notices} />
                    ) : null}
                    <ApplicationEnvironments
                        environments={applicationEnvironments}
                        observedProjects={
                            observedLoading ? undefined : observedProjects
                        }
                        allTokensVisible={allTokensVisible}
                        evaluationsKnown={!evaluationsError}
                        tokensPath={tokensPath}
                        onCreateToken={setCreateTokenIn}
                    />
                </>
            )}
            <ApplicationEvaluations appName={name} />
            {createTokenIn ? (
                <CreateTokenPanel
                    appName={name}
                    preferredEnvironment={createTokenIn}
                    onClose={() => setCreateTokenIn(undefined)}
                />
            ) : null}
        </>
    );
};
