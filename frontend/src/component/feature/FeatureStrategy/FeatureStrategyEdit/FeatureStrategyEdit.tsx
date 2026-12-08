// todo clean up unused exports in this file when removing the `singlePageStrategyForm` flag
import { createUuid } from 'utils/createUuid';
import { type FC, type ReactNode, useEffect, useRef, useState } from 'react';
import useUiConfig from 'hooks/api/getters/useUiConfig/useUiConfig';
import { useRequiredQueryParam } from 'hooks/useRequiredQueryParam';
import { useRequiredPathParam } from 'hooks/useRequiredPathParam';
import useFeatureStrategyApi from 'hooks/api/actions/useFeatureStrategyApi/useFeatureStrategyApi';
import { formatUnknownError } from 'utils/formatUnknownError';
import { useNavigate } from 'react-router';
import useToast from 'hooks/useToast';
import type {
    IFeatureStrategy,
    IStrategy,
    StrategyFormState,
} from 'interfaces/strategy';
import { UPDATE_FEATURE_STRATEGY } from 'component/providers/AccessProvider/permissions';

import { useFormErrors } from 'hooks/useFormErrors';
import { useStrategy } from 'hooks/api/getters/useStrategy/useStrategy';
import { sortStrategyParameters } from 'utils/sortStrategyParameters';
import { useCollaborateData } from 'hooks/useCollaborateData';
import { useFeature } from 'hooks/api/getters/useFeature/useFeature';
import { SuggestPayloadSchema } from './SuggestPayloadSchema.tsx';
import { formatPayloadSchemaPath } from 'component/feature/FeatureView/FeatureOverview/PayloadSchema/payloadSchemaPaths';
import type {
    IFeatureEnvironment,
    IFeatureToggle,
} from 'interfaces/featureToggle';
import {
    strategyComparisonModerator,
    createStrategyPayload,
    hasStrategyPayloadChanged,
} from '../featureStrategy.utils';
import { useChangeRequestsEnabled } from 'hooks/useChangeRequestsEnabled';
import { useChangeRequestApi } from 'hooks/api/actions/useChangeRequestApi/useChangeRequestApi';
import { usePendingChangeRequests } from 'hooks/api/getters/usePendingChangeRequests/usePendingChangeRequests';
import { useTracking } from 'hooks/useTracking';
import {
    editStrategyTracking as createEditStrategyTracking,
    strategyFormVersionProps,
} from '../strategyActionsTracking.ts';
import { FeatureStrategyForm } from '../FeatureStrategyForm/FeatureStrategyForm.tsx';
import { StrategyFormTemplate } from '../FeatureStrategyForm/StrategyFormTemplate.tsx';
import { useScheduledChangeRequestsWithStrategy } from 'hooks/api/getters/useScheduledChangeRequestsWithStrategy/useScheduledChangeRequestsWithStrategy';
import { changeRequestsUpdatingStrategy } from './changeRequestsUpdatingStrategy.ts';
import { constraintId } from 'constants/constraintId.ts';
import { apiPayloadConstraintReplacer } from 'utils/api-payload-constraint-replacer.ts';
import { summarizeStrategy } from '../summarizeStrategy.ts';
import { useDefaultProjectSettings } from 'hooks/useDefaultProjectSettings';
import { createFeatureStrategy } from 'utils/createFeatureStrategy.ts';
import { refreshFeatureChangeRequests } from 'utils/refreshAllPendingChangeRequests.ts';
import type { UpdateFeatureStrategySchema } from 'openapi/index.ts';
import { useUiFlag } from 'hooks/useUiFlag';
import { withIncompleteConstraintsDiscarded } from 'hooks/api/getters/useConstraintsValidation/useConstraintsValidation';
import { useUnsavedChangesGuard } from 'component/common/SidebarModal/ModalCloseGuard';

const addIdSymbolToConstraints = (strategy: IFeatureStrategy) => {
    return strategy.constraints.map((constraint) => {
        return { ...constraint, [constraintId]: createUuid() };
    });
};

export const FeatureStrategyEdit = () => {
    const projectId = useRequiredPathParam('projectId');
    const featureId = useRequiredPathParam('featureId');
    const environmentId = useRequiredQueryParam('environmentId');
    const strategyId = useRequiredQueryParam('strategyId');
    const { feature, refetchFeature } = useFeature(projectId, featureId);

    const ref = useRef<IFeatureToggle>(feature);

    const { data, staleDataNotification, forceRefreshCache } =
        useCollaborateData<IFeatureToggle>(
            {
                unleashGetter: useFeature,
                params: [projectId, featureId],
                dataKey: 'feature',
                refetchFunctionKey: 'refetchFeature',
                options: {},
            },
            feature,
            {
                afterSubmitAction: refetchFeature,
            },
            strategyComparisonModerator(environmentId, strategyId),
        );

    useEffect(() => {
        if (ref.current.name === '' && feature.name) {
            forceRefreshCache(feature);
            ref.current = feature;
        }
    }, [feature]);

    const environmentConfig: IFeatureEnvironment | undefined =
        data?.environments.find((env) => env.name === environmentId);

    const foundStrategy = environmentConfig?.strategies.find(
        (strategy) => strategy.id === strategyId,
    );

    const savedStrategy =
        foundStrategy ??
        environmentConfig?.releasePlans
            ?.flatMap((plan) =>
                plan.milestones.flatMap((milestone) => milestone.strategies),
            )
            .find((strategy) => strategy.id === strategyId);

    const strategyName = savedStrategy?.name || savedStrategy?.strategyName;

    const { strategyDefinition, loading: strategyDefinitionLoading } =
        useStrategy(strategyName);
    const { loading: projectLoading } = useDefaultProjectSettings(projectId);

    const loading =
        projectLoading || Boolean(savedStrategy && strategyDefinitionLoading);

    if (!loading && (!savedStrategy || !strategyDefinition)) {
        return null;
    }

    const previousStrategy: StrategyFormState = savedStrategy
        ? {
              ...savedStrategy,
              constraints: addIdSymbolToConstraints(savedStrategy),
              name: strategyName || '',
          }
        : { name: '' };

    return (
        <FeatureStrategyEditForm
            key={loading ? 'loading' : JSON.stringify(savedStrategy)}
            loading={loading}
            projectId={projectId}
            featureId={featureId}
            environmentId={environmentId}
            strategyId={strategyId}
            feature={data ?? feature}
            refetchFeature={refetchFeature}
            previousStrategy={previousStrategy}
            strategyScope={
                savedStrategy && 'milestoneId' in savedStrategy
                    ? 'milestone'
                    : 'default'
            }
            strategyDefinition={strategyDefinition}
            staleDataNotification={staleDataNotification}
        />
    );
};

type FeatureStrategyEditFormProps = {
    loading: boolean;
    projectId: string;
    featureId: string;
    environmentId: string;
    strategyId: string;
    feature: IFeatureToggle;
    refetchFeature: () => void;
    previousStrategy: StrategyFormState;
    strategyScope: FeatureEnvironmentStrategyScope;
    strategyDefinition?: IStrategy;
    staleDataNotification: ReactNode;
};

const FeatureStrategyEditForm: FC<FeatureStrategyEditFormProps> = ({
    loading,
    projectId,
    featureId,
    environmentId,
    strategyId,
    feature,
    refetchFeature,
    previousStrategy,
    strategyScope,
    strategyDefinition,
    staleDataNotification,
}) => {
    const singlePageStrategyForm = useUiFlag('singlePageStrategyForm');

    const { defaultStickiness } = useDefaultProjectSettings(projectId);
    const [initialStrategy] = useState<StrategyFormState>(() => ({
        ...previousStrategy,
        parameters: {
            ...(strategyDefinition &&
                createFeatureStrategy(
                    featureId,
                    strategyDefinition,
                    defaultStickiness,
                ).parameters),
            ...previousStrategy.parameters,
        },
    }));
    const [strategy, setStrategy] = useState(initialStrategy);
    const {
        updateStrategyOnFeature,
        updateMilestoneStrategyOnFeature,
        loading: saving,
    } = useFeatureStrategyApi();
    const { setToastData, setToastApiError } = useToast();
    const errors = useFormErrors();
    const { uiConfig } = useUiConfig();
    const { unleashUrl } = uiConfig;
    const navigate = useNavigate();
    const { addChange, loading: changeRequestLoading } = useChangeRequestApi();
    const { isChangeRequestConfigured } = useChangeRequestsEnabled(projectId);
    const { refetch: refetchChangeRequests, data: pendingChangeRequests } =
        usePendingChangeRequests(projectId);

    const viaChangeRequest = isChangeRequestConfigured(environmentId);
    const editStrategyTracking = createEditStrategyTracking({
        strategyScope,
        viaChangeRequest,
        ...strategyFormVersionProps(singlePageStrategyForm),
    });
    const trackEditStrategy = useTracking(editStrategyTracking);
    const { changeRequests: scheduledChangeRequestsThatUseStrategy } =
        useScheduledChangeRequestsWithStrategy(projectId, strategyId);
    const conflictingChangeRequestCount =
        changeRequestsUpdatingStrategy(
            pendingChangeRequests,
            featureId,
            strategyId,
        ).length + (scheduledChangeRequestsThatUseStrategy?.length ?? 0);

    const payload = createStrategyPayload(
        singlePageStrategyForm
            ? withIncompleteConstraintsDiscarded(strategy)
            : strategy,
    );
    useUnsavedChangesGuard(
        singlePageStrategyForm &&
            !loading &&
            hasStrategyPayloadChanged(initialStrategy, payload),
    );

    const onStrategyEdit = async (payload: UpdateFeatureStrategySchema) => {
        const updateFn =
            strategyScope === 'milestone'
                ? updateMilestoneStrategyOnFeature
                : updateStrategyOnFeature;

        await updateFn(
            projectId,
            featureId,
            environmentId,
            strategyId,
            payload,
        );

        setToastData({
            text: 'Strategy updated',
            type: 'success',
        });
    };

    const onStrategyRequestEdit = async (
        payload: UpdateFeatureStrategySchema,
    ) => {
        await addChange(projectId, environmentId, {
            action:
                strategyScope === 'milestone'
                    ? 'updateMilestoneStrategy'
                    : 'updateStrategy',
            feature: featureId,
            payload: { ...payload, id: strategyId },
        });
        setToastData({
            text: 'Change added to draft',
            type: 'success',
        });
        refetchChangeRequests();
        await Promise.all([
            refetchChangeRequests(),
            refreshFeatureChangeRequests(projectId, featureId),
        ]);
    };

    const onSubmit = async () => {
        try {
            await trackEditStrategy.mutation(
                () =>
                    viaChangeRequest
                        ? onStrategyRequestEdit(payload)
                        : onStrategyEdit(payload),
                {
                    previous: summarizeStrategy(previousStrategy),
                    current: summarizeStrategy(strategy),
                    conflictingChangeRequestCount,
                },
            );
            refetchFeature();
            navigate(formatFeaturePath(projectId, featureId));
        } catch (error: unknown) {
            setToastApiError(formatUnknownError(error));
        }
    };

    const variantsNotice = !feature.payloadSchema ? (
        <SuggestPayloadSchema
            projectId={projectId}
            variants={previousStrategy.variants ?? []}
            createSchemaPath={formatPayloadSchemaPath(projectId, featureId)}
        />
    ) : undefined;

    return (
        <StrategyFormTemplate
            loading={loading}
            formatApiCode={
                strategyDefinition &&
                (() =>
                    formatUpdateStrategyApiCode({
                        strategyScope,
                        projectId,
                        featureId,
                        environmentId,
                        strategyId,
                        strategy: payload,
                        strategyDefinition,
                        unleashUrl,
                    }))
            }
        >
            <FeatureStrategyForm
                feature={feature}
                strategy={strategy}
                setStrategy={setStrategy}
                environmentId={environmentId}
                onSubmit={onSubmit}
                loading={saving || changeRequestLoading}
                permission={UPDATE_FEATURE_STRATEGY}
                errors={errors}
                changeRequestsEnabled={viaChangeRequest}
                tracking={editStrategyTracking}
                variantsNotice={variantsNotice}
            />
            {staleDataNotification}
        </StrategyFormTemplate>
    );
};

export const formatFeaturePath = (
    projectId: string,
    featureId: string,
): string => {
    return `/projects/${projectId}/features/${featureId}`;
};

export const formatEditStrategyPath = (
    projectId: string,
    featureId: string,
    environmentId: string,
    strategyId: string,
): string => {
    const params = new URLSearchParams({ environmentId, strategyId });

    return `/projects/${projectId}/features/${featureId}/strategies/edit?${params}`;
};

export type FeatureEnvironmentStrategyScope = 'default' | 'milestone';

type FormatUpdateStrategyApiCodeProps = {
    strategyScope?: FeatureEnvironmentStrategyScope;
    projectId: string;
    featureId: string;
    environmentId: string;
    strategyId: string;
    strategy: UpdateFeatureStrategySchema;
    strategyDefinition: IStrategy;
    unleashUrl?: string;
};

export const formatUpdateStrategyApiCode = ({
    strategyScope = 'default',
    projectId,
    featureId,
    environmentId,
    strategyId,
    strategy,
    strategyDefinition,
    unleashUrl,
}: FormatUpdateStrategyApiCodeProps): string => {
    if (!unleashUrl) {
        return '';
    }

    // Sort the strategy parameters payload so that they match
    // the order of the input fields in the form, for usability.
    const sortedStrategy = {
        ...strategy,
        parameters: sortStrategyParameters(
            strategy.parameters ?? {},
            strategyDefinition,
        ),
    };

    const baseUrl = `${unleashUrl}/api/admin/projects/${projectId}/features/${featureId}/environments/${environmentId}`;
    const url =
        strategyScope === 'milestone'
            ? `${baseUrl}/milestone-strategies/${strategyId}`
            : `${baseUrl}/strategies/${strategyId}`;

    const payload = JSON.stringify(
        sortedStrategy,
        apiPayloadConstraintReplacer,
        2,
    );

    return `curl --location --request PUT '${url}' \\
    --header 'Authorization: INSERT_API_KEY' \\
    --header 'Content-Type: application/json' \\
    --data-raw '${payload}'`;
};
