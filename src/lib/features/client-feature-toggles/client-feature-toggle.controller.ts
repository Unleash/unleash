import memoizee from 'memoizee';
import type { Response } from 'express';
import { buildFeatureRule } from '@unleash/yggdrasil-engine';
// eslint-disable-next-line import/no-extraneous-dependencies
import hashSum from 'hash-sum';
import Controller from '../../routes/controller.js';
import type {
    IClientSegment,
    IFlagResolver,
    IUnleashConfig,
} from '../../types/index.js';
import type { FeatureToggleService } from '../feature-toggle/feature-toggle-service.js';
import type { Logger } from '../../logger.js';
import { querySchema } from '../../schema/feature-schema.js';
import type { IFeatureToggleQuery } from '../../types/model.js';
import NotFoundError from '../../error/notfound-error.js';
import type { IAuthRequest } from '../../routes/unleash-types.js';
import ApiUser from '../../types/api-user.js';
import { ALL, isAllProjects } from '../../types/models/api-token.js';
import type { FeatureConfigurationClient } from '../feature-toggle/types/feature-toggle-strategies-store-type.js';
import type { ClientSpecService } from '../../services/client-spec-service.js';
import type { ClientSdkUsageService } from '../client-sdk-usage/client-sdk-usage-service.js';
import type { OpenApiService } from '../../services/openapi-service.js';
import { NONE } from '../../types/permissions.js';
import { createResponseSchema } from '../../openapi/util/create-response-schema.js';
import type { ClientFeaturesQuerySchema } from '../../openapi/spec/client-features-query-schema.js';
import type EventEmitter from 'events';
import {
    clientFeatureSchema,
    type ClientFeatureSchema,
} from '../../openapi/spec/client-feature-schema.js';
import {
    clientFeaturesSchema,
    type ClientFeaturesSchema,
} from '../../openapi/spec/client-features-schema.js';
import type ConfigurationRevisionService from '../feature-toggle/configuration-revision-service.js';
import type { ClientFeatureToggleService } from './client-feature-toggle-service.js';
import { createClientPayloadCanonicalizer } from './client-payload-canonicalizer.js';
import {
    CLIENT_METRICS_NAMEPREFIX,
    CLIENT_METRICS_PROJECT,
    CLIENT_METRICS_TAGS,
} from '../../internals.js';
import type { IUnleashServices } from '../../services/index.js';

const version = 2;

type ClientFeatureWithRule = FeatureConfigurationClient &
    Pick<ClientFeatureSchema, 'enabledRule'>;
type FeaturesAndSegments = [ClientFeatureWithRule[], IClientSegment[]];

export function responseCacheKey(
    query: IFeatureToggleQuery,
    revisionId: number,
): string {
    return `${JSON.stringify(query)}:${revisionId}`;
}

export interface QueryOverride {
    project?: string[];
    environment?: string;
}

interface IMeta {
    revisionId: number;
    etag: string;
    queryHash: string;
}

export default class FeatureController extends Controller {
    private readonly logger: Logger;

    private clientFeatureToggleService: ClientFeatureToggleService;

    private clientSpecService: ClientSpecService;

    private clientSdkUsageService: ClientSdkUsageService;

    private openApiService: OpenApiService;

    private configurationRevisionService: ConfigurationRevisionService;

    private featureToggleService: FeatureToggleService;

    private eventBus: EventEmitter;

    private flagResolver: IFlagResolver;

    private featuresAndSegments: (
        query: IFeatureToggleQuery,
        cacheKey: string,
    ) => Promise<FeaturesAndSegments>;

    private serializeClientFeatures: (
        cacheKey: string,
        payload: ClientFeaturesSchema,
    ) => Buffer;

    constructor(
        {
            clientFeatureToggleService,
            clientSpecService,
            clientSdkUsageService,
            openApiService,
            configurationRevisionService,
            featureToggleService,
        }: Pick<
            IUnleashServices,
            | 'clientFeatureToggleService'
            | 'clientSpecService'
            | 'clientSdkUsageService'
            | 'openApiService'
            | 'configurationRevisionService'
            | 'featureToggleService'
        >,
        config: IUnleashConfig,
    ) {
        super(config);
        const { clientFeatureCaching } = config;
        this.clientFeatureToggleService = clientFeatureToggleService;
        this.clientSpecService = clientSpecService;
        this.clientSdkUsageService = clientSdkUsageService;
        this.openApiService = openApiService;
        this.configurationRevisionService = configurationRevisionService;
        this.featureToggleService = featureToggleService;
        this.eventBus = config.eventBus;
        this.flagResolver = config.flagResolver;
        this.logger = config.getLogger('client-api/feature.js');

        this.route({
            method: 'get',
            path: '/:featureName',
            handler: this.getFeatureToggle,
            permission: NONE,
            middleware: [
                openApiService.validPath({
                    release: { stable: '4.14.0' },
                    operationId: 'getClientFeature',
                    summary: 'Get a single feature flag',
                    description:
                        'Gets all the client data for a single flag. Contains the exact same information about a flag as the `/api/client/features` endpoint does, but only contains data about the specified flag. All SDKs should use `/api/client/features`',
                    tags: ['Client'],
                    responses: {
                        200: createResponseSchema('clientFeatureSchema'),
                    },
                }),
            ],
        });

        this.route({
            method: 'get',
            path: '',
            handler: this.getAll,
            permission: NONE,
            middleware: [
                openApiService.validPath({
                    summary: 'Get all flags (SDK)',
                    description:
                        'Returns the SDK configuration for all feature flags that are available to the provided API key. Used by SDKs to configure local evaluation',
                    release: { stable: '4.14.0' },
                    operationId: 'getAllClientFeatures',
                    tags: ['Client'],
                    responses: {
                        200: createResponseSchema('clientFeaturesSchema'),
                    },
                }),
            ],
        });

        if (clientFeatureCaching.enabled) {
            // the memoized payloads are retained for maxAge, and several
            // revisions can be cached at the same time, so the canonicalizer
            // has to outlive a single cache entry to share representatives
            // across them
            const canonicalizer = createClientPayloadCanonicalizer();
            this.featuresAndSegments = memoizee(
                (query: IFeatureToggleQuery, _cacheKey: string) =>
                    this.resolveFeaturesAndSegments(query).then(
                        ([features, segments]): FeaturesAndSegments => {
                            features.forEach(canonicalizer.feature);
                            segments.forEach(canonicalizer.segment);
                            return [features, segments];
                        },
                    ),
                {
                    promise: true,
                    maxAge: clientFeatureCaching.maxAge,
                    normalizer([_query, cacheKey]) {
                        return cacheKey;
                    },
                },
            );
        } else {
            this.featuresAndSegments = this.resolveFeaturesAndSegments;
        }

        if (clientFeatureCaching.enabled) {
            this.serializeClientFeatures = memoizee(
                (_cacheKey: string, payload: ClientFeaturesSchema): Buffer =>
                    this.openApiService.serializeWithValidation(
                        clientFeaturesSchema.$id,
                        payload,
                    ),
                {
                    maxAge: clientFeatureCaching.maxAge,
                    normalizer([cacheKey]) {
                        return cacheKey;
                    },
                },
            );
        } else {
            this.serializeClientFeatures = (
                _cacheKey: string,
                payload: ClientFeaturesSchema,
            ): Buffer =>
                this.openApiService.serializeWithValidation(
                    clientFeaturesSchema.$id,
                    payload,
                );
        }
    }

    private async resolveFeaturesAndSegments(
        query?: IFeatureToggleQuery,
    ): Promise<FeaturesAndSegments> {
        const [features, segments] = await Promise.all([
            this.clientFeatureToggleService.getClientFeatures(query),
            this.clientFeatureToggleService.getActiveSegmentsForClient(),
        ]);

        if (this.flagResolver.isEnabled('sdkProtocolV3')) {
            const upgradedFeatures = features.map((feature) => ({
                ...feature,
                enabledRule: buildFeatureRule(feature),
            }));
            return [upgradedFeatures, segments];
        }

        return [features, segments];
    }

    private async resolveQuery(
        req: IAuthRequest,
    ): Promise<IFeatureToggleQuery> {
        const { user, query } = req;

        const override: QueryOverride = {};
        if (user instanceof ApiUser) {
            if (!isAllProjects(user.projects)) {
                override.project = user.projects;
            }
            if (user.environment !== ALL) {
                override.environment = user.environment;
            }
        }

        const inlineSegmentConstraints =
            !this.clientSpecService.requestSupportsSpec(req, 'segments');

        return this.prepQuery({
            ...query,
            ...override,
            inlineSegmentConstraints,
        });
    }

    // eslint-disable-next-line @typescript-eslint/explicit-module-boundary-types
    private paramToArray(param: any) {
        if (!param) {
            return param;
        }
        return Array.isArray(param) ? param : [param];
    }

    private async prepQuery({
        tag,
        project,
        namePrefix,
        environment,
        inlineSegmentConstraints,
    }: IFeatureToggleQuery): Promise<IFeatureToggleQuery> {
        if (
            !tag &&
            !project &&
            !namePrefix &&
            !environment &&
            !inlineSegmentConstraints
        ) {
            return {};
        }

        const tagQuery = this.paramToArray(tag);
        const projectQuery = this.paramToArray(project);

        if (namePrefix) {
            this.eventBus.emit(CLIENT_METRICS_NAMEPREFIX, { namePrefix });
        }

        if (tagQuery?.length) {
            this.eventBus.emit(CLIENT_METRICS_TAGS, {
                tags: tagQuery.map(String),
            });
        }

        if (projectQuery?.length) {
            this.eventBus.emit(CLIENT_METRICS_PROJECT, {
                projects: projectQuery.map(String),
            });
        }
        const query = await querySchema.validateAsync({
            tag: tagQuery,
            project: projectQuery,
            namePrefix,
            environment,
            inlineSegmentConstraints,
        });

        if (query.tag) {
            query.tag = query.tag.map((q) => q.split(':'));
        }

        return query;
    }

    async getAll(
        req: IAuthRequest,
        res: Response<ClientFeaturesSchema>,
    ): Promise<void> {
        // Before the ETag check, so polls answered with 304 are recorded too.
        if (this.flagResolver.isEnabled('recordClientSdkUsage')) {
            this.clientSdkUsageService.record(req);
        }
        const query = await this.resolveQuery(req);

        const userVersion = req.headers['if-none-match'];
        const meta = await this.calculateMeta(query);
        const { etag } = meta;

        res.setHeader('ETag', etag);

        if (userVersion !== undefined && etag === userVersion) {
            res.status(304);
            res.getHeaderNames().forEach((header) => {
                res.removeHeader(header);
            });
            res.end();
            return;
        }

        const cacheKey = responseCacheKey(query, meta.revisionId);
        const [features, segments] = await this.featuresAndSegments(
            query,
            cacheKey,
        );

        const supportsSegments = this.clientSpecService.requestSupportsSpec(
            req,
            'segments',
        );
        const payload: ClientFeaturesSchema = supportsSegments
            ? {
                  version,
                  features,
                  query: { ...query },
                  segments,
                  meta,
              }
            : { version, features, query, meta };

        if (this.flagResolver.isEnabled('cacheFeatureSerialization')) {
            const serialized = this.serializeClientFeatures(
                `${cacheKey}:segments=${supportsSegments}`,
                payload,
            );

            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            (res as Response).status(200).send(serialized);
        } else {
            this.openApiService.respondWithValidation(
                200,
                res,
                clientFeaturesSchema.$id,
                payload,
            );
        }
    }

    async calculateMeta(query: IFeatureToggleQuery): Promise<IMeta> {
        const revisionId =
            await this.configurationRevisionService.getMaxRevisionId(
                query.environment,
            );

        const queryHash = hashSum(query);
        const etag = `"${queryHash}:${revisionId}:v1"`;
        return { revisionId, etag, queryHash };
    }

    async getFeatureToggle(
        req: IAuthRequest<{ featureName: string }, ClientFeaturesQuerySchema>,
        res: Response<ClientFeatureSchema>,
    ): Promise<void> {
        const name = req.params.featureName;
        const featureQuery = await this.resolveQuery(req);
        const q = { ...featureQuery, namePrefix: name };

        const toggles =
            await this.clientFeatureToggleService.getClientFeatures(q);

        const toggle = toggles.find((t) => t.name === name);
        if (!toggle) {
            throw new NotFoundError(`Could not find feature flag ${name}`);
        }
        this.openApiService.respondWithValidation(
            200,
            res,
            clientFeatureSchema.$id,
            {
                ...toggle,
            },
        );
    }
}
