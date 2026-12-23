import type { FeatureToggleService } from '../feature-toggle/feature-toggle-service.js';
import type { SdkContextSchema } from '../../openapi/spec/sdk-context-schema.js';
import { ALL } from '../../types/models/api-token.js';
import type { PlaygroundFeatureSchema } from '../../openapi/spec/playground-feature-schema.js';
import type {
    IFlagResolver,
    ISegment,
    ISegmentReadModel,
    IUnleashConfig,
} from '../../types/index.js';
import { offlineUnleashClient } from './offline-unleash-client.js';
import type { FeatureInterface } from '../../features/playground/feature-evaluator/feature.js';
import type {
    EvaluatedPlaygroundStrategy,
    FeatureStrategiesEvaluationResult,
} from '../../features/playground/feature-evaluator/client.js';
import type { FeatureConfigurationClient } from '../feature-toggle/types/feature-toggle-strategies-store-type.js';
import {
    countCombinations,
    generateCombinations,
    splitByComma,
} from './generateObjectCombinations.js';
import groupBy from 'lodash.groupby';
import { omitKeys } from '../../util/index.js';
import { unique } from '../../util/unique.js';
import type {
    AdvancedPlaygroundFeatureSchema,
    playgroundStrategyEvaluation,
} from '../../openapi/index.js';
import type { AdvancedPlaygroundEnvironmentFeatureSchema } from '../../openapi/spec/advanced-playground-environment-feature-schema.js';
import {
    validateContextComplexity,
    validateQueryComplexity,
} from './validateQueryComplexity.js';
import type { IPrivateProjectChecker } from '../private-project/privateProjectCheckerType.js';
import { defaultVariant } from 'unleash-client/lib/variant.js';
import { cleanContext } from './clean-context.js';
import { NotFoundError } from '../../error/index.js';
import type { IPlaygroundReadModel } from './playground-read-model-type.js';

type EvaluationInput = {
    features: FeatureConfigurationClient[];
    segments: ISegment[];
    featureProject: Record<string, string>;
    context: SdkContextSchema;
    environment: string;
};

export type AdvancedPlaygroundEnvironmentFeatureEvaluationResult = Omit<
    AdvancedPlaygroundEnvironmentFeatureSchema,
    'strategies'
> & {
    strategies: {
        result: boolean | typeof playgroundStrategyEvaluation.unknownResult;
        data: EvaluatedPlaygroundStrategy[];
    };
};

export type AdvancedPlaygroundFeatureEvaluationResult = Omit<
    AdvancedPlaygroundFeatureSchema,
    'environments'
> & {
    environments: Record<
        string,
        AdvancedPlaygroundEnvironmentFeatureEvaluationResult[]
    >;
};

export type PlaygroundFeatureEvaluationResult = Omit<
    PlaygroundFeatureSchema,
    'strategies'
> & {
    strategies: {
        result: boolean | typeof playgroundStrategyEvaluation.unknownResult;
        data: EvaluatedPlaygroundStrategy[];
    };
};

export class PlaygroundService {
    private readonly featureToggleService: Pick<
        FeatureToggleService,
        'getPlaygroundFeatures'
    >;

    private readonly flagResolver: IFlagResolver;

    private readonly privateProjectChecker: IPrivateProjectChecker;

    private readonly segmentReadModel: ISegmentReadModel;

    private readonly playgroundReadModel: IPlaygroundReadModel;

    constructor(
        config: IUnleashConfig,
        {
            featureToggleService,
            privateProjectChecker,
            playgroundReadModel,
        }: {
            featureToggleService: Pick<
                FeatureToggleService,
                'getPlaygroundFeatures'
            >;
            privateProjectChecker: IPrivateProjectChecker;
            playgroundReadModel: IPlaygroundReadModel;
        },
        segmentReadModel: ISegmentReadModel,
    ) {
        this.flagResolver = config.flagResolver;
        this.featureToggleService = featureToggleService;
        this.privateProjectChecker = privateProjectChecker;
        this.segmentReadModel = segmentReadModel;
        this.playgroundReadModel = playgroundReadModel;
    }

    async evaluateAdvancedQuery(
        projects: typeof ALL | string[],
        environments: string[],
        context: SdkContextSchema,
        userId: number,
    ): Promise<{
        result: AdvancedPlaygroundFeatureEvaluationResult[];
        invalidContextProperties: string[];
    }> {
        // used for runtime control, do not remove
        const { payload } = this.flagResolver.getVariant('advancedPlayground');
        const limit =
            payload?.value &&
            Number.isInteger(Number.parseInt(payload?.value, 10))
                ? Number.parseInt(payload?.value, 10)
                : 15000;

        const segments = await this.segmentReadModel.getActive();

        const filteredProjects = await this.filterAccessibleProjects(
            projects,
            userId,
        );

        const { context: cleanedContext, removedProperties } =
            cleanContext(context);
        const contextDimensions = splitByComma(cleanedContext);
        const contextCombinationsCount = countCombinations(contextDimensions);
        validateContextComplexity(contextCombinationsCount, limit);

        const uniqueEnvironments = unique(environments);
        const [anyEnvironment, ...rest] = uniqueEnvironments;
        const anyEnvironmentFeatures = await this.resolveFeatures(
            filteredProjects,
            anyEnvironment,
        );
        validateQueryComplexity(
            uniqueEnvironments.length,
            anyEnvironmentFeatures.features.length,
            contextCombinationsCount,
            limit,
        );

        const environmentFeatures = [
            anyEnvironmentFeatures,
            ...(await Promise.all(
                rest.map((env) => this.resolveFeatures(filteredProjects, env)),
            )),
        ];
        const contexts = generateCombinations(contextDimensions);

        const results = await Promise.all(
            environmentFeatures.flatMap(
                ({ features, featureProject, environment }) =>
                    contexts.map((singleContext) =>
                        this.evaluate({
                            features,
                            featureProject,
                            context: singleContext,
                            segments,
                            environment,
                        }),
                    ),
            ),
        );
        const items = results.flat();
        const itemsByName = groupBy(items, (item) => item.name);
        const result = Object.values(itemsByName).map((entries) => {
            const groupedEnvironments = groupBy(
                entries,
                (entry) => entry.environment,
            );
            return {
                name: entries[0].name,
                projectId: entries[0].projectId,
                environments: groupedEnvironments,
            };
        });

        return {
            result,
            invalidContextProperties: removedProperties,
        };
    }

    private async filterAccessibleProjects(
        projects: typeof ALL | string[],
        userId: number,
    ): Promise<typeof ALL | string[]> {
        const projectAccess =
            await this.privateProjectChecker.getUserAccessibleProjects(userId);
        if (projectAccess.mode === 'all') {
            return projects;
        }
        if (projects === ALL) {
            return projectAccess.projects;
        }
        return projects.filter((project) =>
            projectAccess.projects.includes(project),
        );
    }

    private async evaluate({
        featureProject,
        features,
        segments,
        context,
        environment,
    }: EvaluationInput): Promise<
        AdvancedPlaygroundEnvironmentFeatureEvaluationResult[]
    > {
        const [head, ...rest] = features;
        if (!head) {
            return [];
        } else {
            const client = offlineUnleashClient({
                features: [head, ...rest],
                context,
                segments,
            });

            const variantsMap = features.reduce((acc, feature) => {
                acc[feature.name] = feature.variants;
                return acc;
            }, Object.create<
                Record<string, FeatureConfigurationClient['variants']>
            >(null));

            const clientContext = {
                ...context,
                currentTime: context.currentTime
                    ? new Date(context.currentTime)
                    : undefined,
            };

            return client
                .getFeatureToggleDefinitions()
                .map((feature: FeatureInterface) => {
                    const strategyEvaluationResult: FeatureStrategiesEvaluationResult =
                        client.isEnabled(feature.name, clientContext);

                    const hasUnsatisfiedDependency =
                        strategyEvaluationResult.hasUnsatisfiedDependency;
                    const isEnabled =
                        strategyEvaluationResult.result === true &&
                        feature.enabled &&
                        !hasUnsatisfiedDependency;

                    const variant = {
                        ...(isEnabled
                            ? client.forceGetVariant(
                                  feature.name,
                                  strategyEvaluationResult,
                                  clientContext,
                              )
                            : defaultVariant),
                        feature_enabled: isEnabled,
                    };

                    return {
                        isEnabled,
                        isEnabledInCurrentEnvironment: feature.enabled,
                        hasUnsatisfiedDependency,
                        strategies: {
                            result: strategyEvaluationResult.result,
                            data: strategyEvaluationResult.strategies,
                        },
                        projectId: featureProject[feature.name],
                        variant,
                        name: feature.name,
                        environment,
                        context,
                        variants:
                            strategyEvaluationResult.variants ||
                            variantsMap[feature.name] ||
                            [],
                    };
                });
        }
    }

    private async resolveFeatures(
        projects: typeof ALL | string[],
        environment: string,
    ): Promise<
        Pick<EvaluationInput, 'features' | 'featureProject'> & {
            environment: string;
        }
    > {
        const features = await this.featureToggleService.getPlaygroundFeatures({
            project: projects === ALL ? undefined : projects,
            environment,
        });

        const featureProject: Record<string, string> = features.reduce(
            (obj, feature) => {
                obj[feature.name] = feature.project;
                return obj;
            },
            Object.create<Record<string, string>>(null),
        );
        return { features, featureProject, environment };
    }

    async evaluateFeature(
        featureName: string,
        environment: string,
        context: SdkContextSchema,
        userId: number,
    ): Promise<PlaygroundFeatureEvaluationResult> {
        const notFound = new NotFoundError(
            `Could not find feature flag ${featureName}`,
        );

        const [features, segments] = await Promise.all([
            this.playgroundReadModel.getFeatureWithParents(
                featureName,
                environment,
            ),
            this.segmentReadModel.getActive(),
        ]);

        const target = features.find(({ name }) => name === featureName);
        if (
            !target ||
            !(await this.privateProjectChecker.hasAccessToProject(
                userId,
                target.project,
            ))
        ) {
            throw notFound;
        }

        const featureProject = Object.fromEntries(
            features.map(({ name, project }) => [name, project]),
        );

        const result = await this.evaluate({
            features,
            featureProject,
            segments,
            context,
            environment,
        });

        const evaluated = result.find(({ name }) => name === featureName);
        if (!evaluated) {
            throw notFound;
        }

        return omitKeys(evaluated, 'environment', 'context');
    }

    async evaluateQuery(
        projects: typeof ALL | string[],
        environment: string,
        context: SdkContextSchema,
        userId: number,
    ): Promise<PlaygroundFeatureEvaluationResult[]> {
        const filteredProjects = await this.filterAccessibleProjects(
            projects,
            userId,
        );
        const [{ features, featureProject }, segments] = await Promise.all([
            this.resolveFeatures(filteredProjects, environment),
            this.segmentReadModel.getActive(),
        ]);

        const result = await this.evaluate({
            features,
            featureProject,
            segments,
            context,
            environment,
        });

        return result.map((item) => omitKeys(item, 'environment', 'context'));
    }
}
