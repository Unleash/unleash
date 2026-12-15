import { type FC, useEffect, useMemo } from 'react';
import { useRequiredPathParam } from 'hooks/useRequiredPathParam';
import { useConnectedInstancesTable } from './useConnectedInstancesTable.tsx';
import { ConnectedInstancesTable } from './ConnectedInstancesTable.tsx';
import { Box, ToggleButton, ToggleButtonGroup } from '@mui/material';
import { useApplicationOverview } from 'hooks/api/getters/useApplicationOverview/useApplicationOverview';
import { useConnectedInstances } from 'hooks/api/getters/useConnectedInstances/useConnectedInstances';
import type { ApplicationEnvironmentInstancesSchemaInstancesItem } from '../../../openapi/index.ts';
import { StringParam, useQueryParam, withDefault } from 'use-query-params';
import { useEventTracker } from 'hooks/useEventTracker';
import { useUiFlag } from 'hooks/useUiFlag';
import { EvaluatedEnvironmentSelect } from '../EvaluatedEnvironmentSelect/EvaluatedEnvironmentSelect.tsx';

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
        });
        if (!currentEnvironment) {
            return [];
        }
        return connectedInstances.instances.map(map);
    }, [JSON.stringify(connectedInstances), currentEnvironment]);

    const { table } = useConnectedInstancesTable(tableData);
    const changeEnvironment = (environment: string) => {
        trackEnvironmentChange();
        setCurrentEnvironment(environment);
    };

    useEffect(() => {
        table.setPageIndex(0);
    }, [currentEnvironment, tableData.length]);

    return (
        <Box>
            <Box sx={{ mb: 3 }}>
                <Box sx={{ mb: 2 }}>
                    Select which environment to display data for. Only
                    environments that have received traffic for this application
                    will be shown here.
                </Box>
                {overviewEnabled ? (
                    <EvaluatedEnvironmentSelect
                        noun='instance'
                        value={selectable.find(
                            (env) => env.name === currentEnvironment,
                        )}
                        environments={selectable}
                        onChange={changeEnvironment}
                    />
                ) : currentEnvironment ? (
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
                        {environments.map((env) => {
                            return (
                                <ToggleButton key={env} value={env}>
                                    {env}
                                </ToggleButton>
                            );
                        })}
                    </ToggleButtonGroup>
                ) : null}
            </Box>
            <ConnectedInstancesTable loading={loading} table={table} />
        </Box>
    );
};
