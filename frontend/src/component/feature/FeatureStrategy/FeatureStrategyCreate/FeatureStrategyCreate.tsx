import { type FC, useState } from 'react';
import { useRequiredPathParam } from 'hooks/useRequiredPathParam';
import { useRequiredQueryParam } from 'hooks/useRequiredQueryParam';
import useUiConfig from 'hooks/api/getters/useUiConfig/useUiConfig';
import useFeatureStrategyApi from 'hooks/api/actions/useFeatureStrategyApi/useFeatureStrategyApi';
import { formatUnknownError } from 'utils/formatUnknownError';
import { useNavigate } from 'react-router';
import useToast from 'hooks/useToast';
import type { IStrategy, StrategyFormState } from 'interfaces/strategy';
import { formatFeaturePath } from '../FeatureStrategyEdit/FeatureStrategyEdit.tsx';
import {
    createStrategyPayload,
    hasStrategyPayloadChanged,
} from '../featureStrategy.utils';
import { CREATE_FEATURE_STRATEGY } from 'component/providers/AccessProvider/permissions';
import { useFormErrors } from 'hooks/useFormErrors';
import { createFeatureStrategy } from 'utils/createFeatureStrategy';
import { useStrategy } from 'hooks/api/getters/useStrategy/useStrategy';
import { useFeature } from 'hooks/api/getters/useFeature/useFeature';
import { useChangeRequestApi } from 'hooks/api/actions/useChangeRequestApi/useChangeRequestApi';
import { useChangeRequestsEnabled } from 'hooks/useChangeRequestsEnabled';
import { usePendingChangeRequests } from 'hooks/api/getters/usePendingChangeRequests/usePendingChangeRequests';
import { useTracking } from 'hooks/useTracking';
import useQueryParams from 'hooks/useQueryParams';
import { useDefaultStrategy } from '../../../project/Project/ProjectSettings/ProjectDefaultStrategySettings/ProjectEnvironment/ProjectEnvironmentDefaultStrategy/EditDefaultStrategy.tsx';
import { FeatureStrategyForm } from '../FeatureStrategyForm/FeatureStrategyForm.tsx';
import { Limit } from 'component/common/Limit/Limit';
import { apiPayloadConstraintReplacer } from 'utils/api-payload-constraint-replacer.ts';
import type { CreateFeatureStrategySchema } from 'openapi/index.ts';
import { summarizeStrategy } from '../summarizeStrategy.ts';
import {
    createStrategyTracking,
    strategyFormVersionProps,
} from '../strategyActionsTracking.ts';
import { useUiFlag } from 'hooks/useUiFlag';
import { withIncompleteConstraintsDiscarded } from 'hooks/api/getters/useConstraintsValidation/useConstraintsValidation';
import { StrategyFormTemplate } from '../FeatureStrategyForm/StrategyFormTemplate.tsx';
import { useUnsavedChangesGuard } from 'component/common/SidebarModal/ModalCloseGuard';

const useStrategyLimit = (strategyCount: number) => {
    const { uiConfig } = useUiConfig();
    const featureEnvironmentStrategiesLimit =
        uiConfig.resourceLimits?.featureEnvironmentStrategies || 100;
    const limitReached = strategyCount >= featureEnvironmentStrategiesLimit;

    return {
        limit: featureEnvironmentStrategiesLimit,
        limitReached,
    };
};

export const FeatureStrategyCreate = () => {
    const projectId = useRequiredPathParam('projectId');
    const featureId = useRequiredPathParam('featureId');
    const environmentId = useRequiredQueryParam('environmentId');
    const strategyName = useRequiredQueryParam('strategyName');
    const { loading: defaultStrategyLoading } = useDefaultStrategy(
        projectId,
        environmentId,
    );
    const shouldUseDefaultStrategy: boolean = JSON.parse(
        useQueryParams().get('defaultStrategy') || 'false',
    );

    const { strategyDefinition, loading: strategyDefinitionLoading } =
        useStrategy(strategyName);

    const loading = defaultStrategyLoading || strategyDefinitionLoading;

    return (
        <FeatureStrategyCreateForm
            key={loading ? 'loading' : 'loaded'}
            loading={loading}
            projectId={projectId}
            featureId={featureId}
            environmentId={environmentId}
            strategyName={strategyName}
            shouldUseDefaultStrategy={shouldUseDefaultStrategy}
            strategyDefinition={strategyDefinition}
        />
    );
};

type FeatureStrategyCreateFormProps = {
    loading: boolean;
    projectId: string;
    featureId: string;
    environmentId: string;
    strategyName: string;
    shouldUseDefaultStrategy: boolean;
    strategyDefinition?: IStrategy;
};

const FeatureStrategyCreateForm: FC<FeatureStrategyCreateFormProps> = ({
    loading,
    projectId,
    featureId,
    environmentId,
    strategyName,
    shouldUseDefaultStrategy,
    strategyDefinition,
}) => {
    const singlePageStrategyForm = useUiFlag('singlePageStrategyForm');

    const { strategy: defaultStrategy, defaultStrategyFallback } =
        useDefaultStrategy(projectId, environmentId);
    const [initialStrategy] = useState<StrategyFormState>(() => {
        if (shouldUseDefaultStrategy) {
            const strategyTemplate = defaultStrategy || defaultStrategyFallback;
            if (strategyTemplate.parameters?.groupId === '') {
                return {
                    ...strategyTemplate,
                    parameters: {
                        ...strategyTemplate.parameters,
                        groupId: featureId,
                    },
                };
            }
            return strategyTemplate;
        }
        if (strategyDefinition) {
            return createFeatureStrategy(
                featureId,
                strategyDefinition,
                defaultStrategyFallback.parameters?.stickiness,
            );
        }
        return { name: strategyName };
    });
    const [strategy, setStrategy] = useState(initialStrategy);

    const errors = useFormErrors();

    const { addStrategyToFeature, loading: saving } = useFeatureStrategyApi();
    const { addChange, loading: changeRequestLoading } = useChangeRequestApi();
    const { setToastData, setToastApiError } = useToast();
    const { uiConfig } = useUiConfig();
    const { unleashUrl } = uiConfig;
    const navigate = useNavigate();

    const { feature, refetchFeature } = useFeature(projectId, featureId);
    const featureEnvironment = feature?.environments.find(
        (featureEnvironment) => featureEnvironment.name === environmentId,
    );
    const strategyCount = featureEnvironment?.strategies.length || 0;
    const { limit, limitReached } = useStrategyLimit(strategyCount);
    const { isChangeRequestConfigured } = useChangeRequestsEnabled(projectId);
    const { refetch: refetchChangeRequests } =
        usePendingChangeRequests(projectId);
    const tracking = createStrategyTracking(
        strategyFormVersionProps(singlePageStrategyForm),
    );
    const trackCreateStrategy = useTracking(tracking);

    const onAddStrategy = async (payload: CreateFeatureStrategySchema) => {
        await addStrategyToFeature(
            projectId,
            featureId,
            environmentId,
            payload,
        );

        setToastData({
            text: 'Strategy created',
            type: 'success',
        });
    };

    const onStrategyRequestAdd = async (
        payload: CreateFeatureStrategySchema,
    ) => {
        await addChange(projectId, environmentId, {
            action: 'addStrategy',
            feature: featureId,
            payload,
        });
        setToastData({
            text: 'Strategy added to draft',
            type: 'success',
        });
        refetchChangeRequests();
    };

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

    const onSubmit = async () => {
        const viaChangeRequest = isChangeRequestConfigured(environmentId);

        try {
            await trackCreateStrategy.mutation(
                () =>
                    viaChangeRequest
                        ? onStrategyRequestAdd(payload)
                        : onAddStrategy(payload),
                { viaChangeRequest, current: summarizeStrategy(strategy) },
            );
            refetchFeature();
            navigate(formatFeaturePath(projectId, featureId));
        } catch (error: unknown) {
            setToastApiError(formatUnknownError(error));
        }
    };

    const emptyFeature = !feature.project;

    if (emptyFeature) return null;

    return (
        <StrategyFormTemplate
            loading={loading}
            formatApiCode={() =>
                formatAddStrategyApiCode(
                    projectId,
                    featureId,
                    environmentId,
                    payload,
                    unleashUrl,
                )
            }
        >
            <FeatureStrategyForm
                feature={feature}
                strategy={strategy}
                setStrategy={setStrategy}
                environmentId={environmentId}
                onSubmit={onSubmit}
                tracking={tracking}
                loading={saving || changeRequestLoading}
                permission={CREATE_FEATURE_STRATEGY}
                errors={errors}
                changeRequestsEnabled={isChangeRequestConfigured(environmentId)}
                canRenamePreexistingVariants
                Limit={
                    <Limit
                        name='strategies in this environment'
                        shortName='strategies'
                        currentValue={strategyCount}
                        limit={limit}
                    />
                }
                disabled={limitReached}
            />
        </StrategyFormTemplate>
    );
};

export const formatCreateStrategyPath = (
    projectId: string,
    featureId: string,
    environmentId: string,
    strategyName: string,
): string => {
    const params = new URLSearchParams({
        environmentId,
        strategyName,
    });

    return `/projects/${projectId}/features/${featureId}/strategies/create?${params}`;
};

export const formatAddStrategyApiCode = (
    projectId: string,
    featureId: string,
    environmentId: string,
    strategy: CreateFeatureStrategySchema,
    unleashUrl?: string,
): string => {
    if (!unleashUrl) {
        return '';
    }

    const url = `${unleashUrl}/api/admin/projects/${projectId}/features/${featureId}/environments/${environmentId}/strategies`;
    const payload = JSON.stringify(strategy, apiPayloadConstraintReplacer, 2);

    return `curl --location --request POST '${url}' \\
    --header 'Authorization: INSERT_API_KEY' \\
    --header 'Content-Type: application/json' \\
    --data-raw '${payload}'`;
};
