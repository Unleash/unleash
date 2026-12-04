import type { Response } from 'express';
import { extractClientIp } from '../../../util/extract-user.js';
import Controller from '../../../routes/controller.js';
import type { IFlagResolver, IUnleashConfig } from '../../../types/index.js';
import type ClientInstanceService from './instance-service.js';
import type { Logger } from '../../../logger.js';
import type { IAuthRequest } from '../../../routes/unleash-types.js';
import type ClientMetricsServiceV2 from '../client-metrics/metrics-service-v2.js';
import { NONE } from '../../../types/permissions.js';
import type {
    IUnleashServices,
    OpenApiService,
} from '../../../services/index.js';
import type { ApiTokenService } from '../../../services/api-token-service.js';
import { createRequestSchema } from '../../../openapi/util/create-request-schema.js';
import {
    emptyResponse,
    getStandardResponses,
} from '../../../openapi/util/standard-responses.js';
import type { BulkMetricsSchema } from '../../../openapi/spec/bulk-metrics-schema.js';
import { clientMetricsEnvBulkSchema } from '../shared/schema.js';
import type { IClientMetricsEnv } from '../client-metrics/client-metrics-store-v2-type.js';
import type {
    Metric,
    MetricsTranslator,
} from '../impact/metrics-translator.js';
import type { ClientMetricsSchema } from '../../../server-impl.js';
import ApiUser from '../../../types/api-user.js';

export default class ClientMetricsController extends Controller {
    logger: Logger;

    clientInstanceService: ClientInstanceService;

    openApiService: OpenApiService;

    metricsV2: ClientMetricsServiceV2;

    metricsTranslator: MetricsTranslator;

    flagResolver: IFlagResolver;

    apiTokenService: ApiTokenService;

    constructor(
        {
            clientInstanceService,
            clientMetricsServiceV2,
            openApiService,
            apiTokenService,
        }: Pick<
            IUnleashServices,
            | 'clientInstanceService'
            | 'clientMetricsServiceV2'
            | 'openApiService'
            | 'apiTokenService'
        >,
        config: IUnleashConfig,
    ) {
        super(config);
        const { getLogger } = config;

        this.logger = getLogger('/api/client/metrics');
        this.clientInstanceService = clientInstanceService;
        this.openApiService = openApiService;
        this.metricsV2 = clientMetricsServiceV2;
        this.apiTokenService = apiTokenService;
        this.flagResolver = config.flagResolver;

        this.route({
            method: 'post',
            path: '',
            handler: this.registerMetrics,
            permission: NONE,
            middleware: [
                openApiService.validPath({
                    tags: ['Client'],
                    summary: 'Register client usage metrics',
                    description: `Registers usage metrics. Stores information about how many times each flag was evaluated to enabled and disabled within a time frame. If provided, this operation will also store data on how many times each feature flag's variants were displayed to the end user.`,
                    release: { stable: '4.14.0' },
                    operationId: 'registerClientMetrics',
                    requestBody: createRequestSchema('clientMetricsSchema'),
                    responses: {
                        ...getStandardResponses(400),
                        202: emptyResponse,
                        204: emptyResponse,
                    },
                }),
            ],
        });

        this.route({
            method: 'post',
            path: '/bulk',
            handler: this.bulkMetrics,
            permission: NONE,
            middleware: [
                this.openApiService.validPath({
                    tags: ['Unleash Edge'],
                    summary: 'Send metrics in bulk',
                    description: `This operation accepts batched metrics from any client. Metrics will be inserted into Unleash's metrics storage`,
                    release: { stable: '5.9.0' },
                    operationId: 'clientBulkMetrics',
                    requestBody: createRequestSchema('bulkMetricsSchema'),
                    responses: {
                        202: emptyResponse,
                        ...getStandardResponses(400, 413, 415),
                    },
                }),
            ],
        });
    }

    private async processPromiseResults(
        promises: Promise<void>[],
    ): Promise<boolean> {
        const results = await Promise.allSettled(promises);
        const rejected = results.filter(
            (result): result is PromiseRejectedResult =>
                result.status === 'rejected',
        );
        if (rejected.length) {
            this.logger.warn(
                'Some promise tasks failed',
                rejected.map((r) => r.reason?.message || r.reason),
            );
        }
        return rejected.length === 0;
    }

    async registerMetrics(
        req: IAuthRequest<void, void, ClientMetricsSchema>,
        res: Response,
    ): Promise<void> {
        if (this.config.flagResolver.isEnabled('disableMetrics')) {
            res.status(204).end();
        } else {
            try {
                const { body: data, user } = req;
                if (data.appName === '') {
                    res.status(400).end();
                    return;
                }
                const clientIp = extractClientIp(req);
                const {
                    impactMetrics,
                    sdkFlavor,
                    sdkFlavorVersion,
                    ...metricsData
                } = data;
                // Only single-consumer reporting has authenticated attribution.
                // Bulk forwarding may combine many consumers behind an Edge credential.
                if (user instanceof ApiUser && user.appName) {
                    metricsData.appName = user.appName;
                }
                const environment =
                    this.metricsV2.resolveMetricsEnvironment(user);

                await this.clientInstanceService.registerInstance(
                    metricsData,
                    clientIp,
                    environment,
                );

                const recordSdkFlavorMetrics = this.getRegisteredMetricsData(
                    metricsData,
                    sdkFlavor,
                    sdkFlavorVersion,
                );

                await this.metricsV2.registerClientMetrics(
                    recordSdkFlavorMetrics,
                    clientIp,
                    environment,
                );
                if (impactMetrics) {
                    await this.metricsV2.registerImpactMetrics(
                        impactMetrics as Metric[],
                    );
                }

                res.getHeaderNames().forEach((header) => {
                    res.removeHeader(header);
                });
                res.status(202).end();
            } catch (_e) {
                res.status(400).end();
            }
        }
    }

    getRegisteredMetricsData(
        metricsData: any,
        sdkFlavor: any,
        sdkFlavorVersion: any,
    ) {
        // sdkFlavor / sdkFlavorVersion are in the metrics PAYLOAD (clientMetricsSchema) same as sdkVersion, not headers.
        // Recording them is gated by the `recordSdkFlavorMetrics` flag.
        const recordSdkFlavorMetrics = this.config.flagResolver.isEnabled(
            'recordSdkFlavorMetrics',
        );
        const usageMetricsData = recordSdkFlavorMetrics
            ? { ...metricsData, sdkFlavor, sdkFlavorVersion }
            : metricsData;
        return usageMetricsData;
    }

    async bulkMetrics(
        req: IAuthRequest<void, void, BulkMetricsSchema>,
        res: Response<void>,
    ): Promise<void> {
        if (this.config.flagResolver.isEnabled('disableMetrics')) {
            res.status(204).end();
        } else {
            const { body, user } = req;
            const clientIp = extractClientIp(req);
            const { metrics, applications, impactMetrics, seenTokens } = body;
            // Edge can aggregate multiple consumers behind one credential.
            // No per-item token identity is available here, so retain reported appNames.
            const promises: Promise<void>[] = [];

            // when an app omits its `environment` and
            // the filter on raw `metrics[]` entries — only metrics
            // matching the token's scope are persisted
            const acceptedEnvironment =
                this.metricsV2.resolveUserEnvironment(user);

            try {
                for (const app of applications) {
                    if (!app.appName) {
                        continue;
                    }
                    // per app `environment` from the body - when this bulk endpoint
                    // forwards metrics from many environments for edge proxies
                    const appEnvironment =
                        app.environment ?? acceptedEnvironment;
                    if (
                        app.sdkType === 'frontend' &&
                        typeof app.sdkVersion === 'string'
                    ) {
                        this.clientInstanceService.registerFrontendClient({
                            appName: app.appName,
                            instanceId: app.instanceId,
                            environment: appEnvironment,
                            sdkType: app.sdkType,
                            sdkVersion: app.sdkVersion,
                            projects: app.projects,
                            // forwarded by Edge for frontend SDKs - backend path already passes `app`
                            sdkFlavor: app.sdkFlavor,
                            sdkFlavorVersion: app.sdkFlavorVersion,
                        });
                    } else {
                        promises.push(
                            this.clientInstanceService.registerBackendClient(
                                app,
                                clientIp,
                                appEnvironment,
                            ),
                        );
                    }
                }
                if (metrics && metrics.length > 0) {
                    const metricsWithAppName = metrics.filter((metric) =>
                        Boolean(metric.appName),
                    );
                    const data: IClientMetricsEnv[] =
                        await clientMetricsEnvBulkSchema.validateAsync(
                            metricsWithAppName,
                        );
                    const filteredData = data.filter(
                        (metric) => metric.environment === acceptedEnvironment,
                    );
                    promises.push(
                        this.metricsV2.registerBulkMetrics(filteredData),
                    );
                }

                if (impactMetrics && impactMetrics.length > 0) {
                    promises.push(
                        this.metricsV2.registerImpactMetrics(impactMetrics),
                    );
                }

                if (seenTokens && seenTokens.length > 0) {
                    promises.push(
                        this.apiTokenService
                            .markSeenByTokens(seenTokens)
                            .catch((error) => {
                                this.logger.warn(
                                    'Failed to mark API tokens as seen from bulk metrics',
                                    error,
                                );
                            }),
                    );
                }

                const ok = await this.processPromiseResults(promises);
                if (!ok) {
                    res.status(400).end();
                } else {
                    res.status(202).end();
                }
            } catch (_e) {
                await this.processPromiseResults(promises);
                res.status(400).end();
            }
        }
    }
}
