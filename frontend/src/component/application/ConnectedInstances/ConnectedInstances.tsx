import { type FC, useEffect, useMemo } from 'react';
import { useRequiredPathParam } from 'hooks/useRequiredPathParam';
import { useConnectedInstancesTable } from './useConnectedInstancesTable.tsx';
import { ConnectedInstancesTable } from './ConnectedInstancesTable.tsx';
import {
    Box,
    styled,
    ToggleButton,
    ToggleButtonGroup,
    Typography,
} from '@mui/material';
import { PageContent } from 'component/common/PageContent/PageContent';
import { useApplicationOverview } from 'hooks/api/getters/useApplicationOverview/useApplicationOverview';
import { useConnectedInstances } from 'hooks/api/getters/useConnectedInstances/useConnectedInstances';
import type { ApplicationEnvironmentInstancesSchemaInstancesItem } from '../../../openapi/index.ts';
import { StringParam, useQueryParam, withDefault } from 'use-query-params';
import { Search } from 'component/common/Search/Search';
import { useEventTracker } from 'hooks/useEventTracker';
import { useUiFlag } from 'hooks/useUiFlag';
import { capitalizeFirst } from 'utils/capitalizeFirst';
import { NeedsAttention } from '../NeedsAttention/NeedsAttention.tsx';
import { EvaluatedEnvironmentSelect } from '../EvaluatedEnvironmentSelect/EvaluatedEnvironmentSelect.tsx';
import { pluralize } from '../pluralize.ts';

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

const StyledActions = styled('div')(({ theme }) => ({
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: theme.spacing(2),
}));

const StyledNotice = styled('div')(({ theme }) => ({
    padding: theme.spacing(2, 4, 2),
}));

const StyledTable = styled('div')(({ theme }) => ({
    '& tbody td': {
        height: theme.spacing(8),
    },
    [theme.breakpoints.up('md')]: {
        '& th:first-of-type, & td:first-of-type': {
            paddingLeft: theme.spacing(2),
        },
    },
}));

const useEnvironments = (application: string) => {
    const { data: applicationOverview } = useApplicationOverview(application);

    const applicationEnvironments = applicationOverview.environments
        .map((env) => env.name)
        .sort();
    const [currentEnvironment, setCurrentEnvironment] = useQueryParam(
        'environment',
        withDefault(StringParam, applicationEnvironments[0]),
    );

    useEffect(() => {
        if (
            applicationEnvironments.length > 0 &&
            !applicationEnvironments.includes(currentEnvironment)
        ) {
            setCurrentEnvironment(applicationEnvironments[0]);
        }
    }, [JSON.stringify(applicationEnvironments), currentEnvironment]);

    return {
        currentEnvironment,
        setCurrentEnvironment,
        environments: applicationEnvironments,
        outdatedSdks:
            applicationOverview.environments.find(
                (env) => env.name === currentEnvironment,
            )?.issues?.outdatedSdks ?? [],
        selectable: applicationEnvironments.map((name) => ({
            name,
            count:
                applicationOverview.environments.find(
                    (env) => env.name === name,
                )?.instanceCount ?? 0,
        })),
    };
};

const useConnectedInstancesTracking = () => {
    const { trackEvent } = useEventTracker();
    useEffect(() => {
        trackEvent('sdk-reporting', {
            props: {
                eventType: 'connected instances opened',
            },
        });
    }, []);
    return () => {
        trackEvent('sdk-reporting', {
            props: {
                eventType: 'connected instances environment changed',
            },
        });
    };
};

export const ConnectedInstances: FC = () => {
    const trackEnvironmentChange = useConnectedInstancesTracking();
    const name = useRequiredPathParam('name');

    const overviewEnabled = useUiFlag('applicationOverview');
    const {
        currentEnvironment,
        setCurrentEnvironment,
        environments,
        outdatedSdks,
        selectable,
    } = useEnvironments(name);

    const { data: connectedInstances, loading } = useConnectedInstances(
        name,
        currentEnvironment,
    );

    const tableData = useMemo(() => {
        const map = ({
            instanceId,
            sdkVersion,
            clientIp,
            lastSeen,
        }: ApplicationEnvironmentInstancesSchemaInstancesItem) => ({
            instanceId,
            ip: clientIp || '',
            sdkVersion: sdkVersion || '',
            lastSeen: lastSeen || '',
            outdated:
                overviewEnabled && outdatedSdks.includes(sdkVersion ?? ''),
        });
        if (!currentEnvironment) {
            return [];
        }
        return connectedInstances.instances.map(map);
    }, [
        JSON.stringify(connectedInstances),
        currentEnvironment,
        overviewEnabled,
        outdatedSdks.join(),
    ]);
    const outdatedCount = tableData.filter(
        (instance) => instance.outdated,
    ).length;

    const [query, setQuery] = useQueryParam(
        'query',
        withDefault(StringParam, ''),
    );
    const search = overviewEnabled ? query : '';
    const { table } = useConnectedInstancesTable(tableData, search);
    const changeEnvironment = (environment: string) => {
        trackEnvironmentChange();
        setCurrentEnvironment(environment);
    };

    useEffect(() => {
        table.setPageIndex(0);
    }, [currentEnvironment, tableData.length, query]);

    const instances = (
        <ConnectedInstancesTable
            loading={loading}
            table={table}
            query={search}
        />
    );

    if (!overviewEnabled) {
        return (
            <Box>
                <Box sx={{ mb: 3 }}>
                    <Box sx={{ mb: 2 }}>
                        Select which environment to display data for. Only
                        environments that have received traffic for this
                        application will be shown here.
                    </Box>
                    {currentEnvironment ? (
                        <ToggleButtonGroup
                            color='primary'
                            value={currentEnvironment}
                            exclusive
                            onChange={(_event, value) => {
                                if (value !== null) {
                                    changeEnvironment(value);
                                }
                            }}
                        >
                            {environments.map((env) => (
                                <ToggleButton key={env} value={env}>
                                    {env}
                                </ToggleButton>
                            ))}
                        </ToggleButtonGroup>
                    ) : null}
                </Box>
                {instances}
            </Box>
        );
    }

    return (
        <PageContent
            disableLoading
            bodyClass='no-padding'
            header={
                <StyledHeader>
                    <StyledHeaderText>
                        <Typography variant='h2'>Instances</Typography>
                        <Typography color='text.secondary'>
                            Instances of this application that reported in the
                            last 24 hours. Switch environment in the menu on the
                            right.
                        </Typography>
                    </StyledHeaderText>
                    <StyledActions>
                        <Search
                            initialValue={query}
                            onChange={(value) => setQuery(value, 'replaceIn')}
                            placeholder='Search by instance, SDK or IP'
                        />
                        <EvaluatedEnvironmentSelect
                            noun='instance'
                            value={selectable.find(
                                (env) => env.name === currentEnvironment,
                            )}
                            environments={selectable}
                            onChange={changeEnvironment}
                        />
                    </StyledActions>
                </StyledHeader>
            }
        >
            {outdatedCount > 0 ? (
                <StyledNotice>
                    <NeedsAttention
                        notices={[
                            {
                                text: `${pluralize(outdatedCount, 'instance')} seen in ${capitalizeFirst(currentEnvironment)} in the last 24 hours ${
                                    outdatedCount === 1 ? 'runs' : 'run'
                                } an outdated SDK. Instances replaced by an upgrade stay listed until 24 hours after they were last seen.`,
                            },
                        ]}
                    />
                </StyledNotice>
            ) : null}
            <StyledTable>{instances}</StyledTable>
        </PageContent>
    );
};
