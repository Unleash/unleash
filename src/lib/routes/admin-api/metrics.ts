import type { Request, Response } from 'express';
import Controller from '../controller.js';
import { NONE, UPDATE_APPLICATION } from '../../types/permissions.js';
import type { IUnleashConfig } from '../../types/option.js';
import type { IUnleashServices } from '../../services/index.js';
import type ClientInstanceService from '../../features/metrics/instance/instance-service.js';
import { createRequestSchema } from '../../openapi/util/create-request-schema.js';
import { createResponseSchema } from '../../openapi/util/create-response-schema.js';
import type { ApplicationSchema } from '../../openapi/spec/application-schema.js';
import type { ApplicationsSchema } from '../../openapi/spec/applications-schema.js';
import {
    emptyResponse,
    getStandardResponses,
} from '../../openapi/util/standard-responses.js';
import type { CreateApplicationSchema } from '../../openapi/spec/create-application-schema.js';
import type { IAuthRequest } from '../unleash-types.js';
import { extractUserIdFromUser } from '../../util/index.js';
import { type IFlagResolver, serializeDates } from '../../types/index.js';
import {
    type ApplicationOverviewSchema,
    applicationOverviewSchema,
} from '../../openapi/spec/application-overview-schema.js';
import type { OpenApiService } from '../../services/index.js';
import { applicationsQueryParameters } from '../../openapi/spec/applications-query-parameters.js';
import {
    type ApplicationFlagsQueryParameters,
    applicationFlagsQueryParameters,
} from '../../openapi/spec/application-flags-query-parameters.js';
import {
    type ApplicationFlagsSchema,
    applicationFlagsSchema,
} from '../../openapi/spec/application-flags-schema.js';
import { normalizeQueryParams } from '../../features/feature-search/search-utils.js';
import { readableApiTokens } from './api-token-permissions.js';
import type { IClientApplications } from '../../types/stores/client-applications-store.js';
import type { IUser } from '../../types/user.js';
import {
    applicationEnvironmentInstancesSchema,
    type ApplicationEnvironmentInstancesSchema,
} from '../../openapi/spec/application-environment-instances-schema.js';
import {
    outdatedSdksSchema,
    type OutdatedSdksSchema,
} from '../../openapi/spec/outdated-sdks-schema.js';
import UnknownFlagsController from '../../features/metrics/unknown-flags/unknown-flags-controller.js';

class MetricsController extends Controller {
    private clientInstanceService: ClientInstanceService;

    private flagResolver: IFlagResolver;

    private openApiService: OpenApiService;

    private apiTokenV2Service: IUnleashServices['apiTokenV2Service'];

    private accessService: IUnleashServices['accessService'];

    constructor(
        config: IUnleashConfig,
        {
            clientInstanceService,
            unknownFlagsService,
            openApiService,
            apiTokenV2Service,
            accessService,
        }: Pick<
            IUnleashServices,
            | 'clientInstanceService'
            | 'unknownFlagsService'
            | 'openApiService'
            | 'apiTokenV2Service'
            | 'accessService'
        >,
    ) {
        super(config);

        this.clientInstanceService = clientInstanceService;
        this.apiTokenV2Service = apiTokenV2Service;
        this.accessService = accessService;
        this.openApiService = openApiService;
        this.flagResolver = config.flagResolver;

        // deprecated routes
        this.get('/seen-toggles', this.deprecated);
        this.get('/seen-apps', this.deprecated);
        this.get('/feature-toggles', this.deprecated);
        this.get('/feature-toggles/:name', this.deprecated);

        this.use(
            '/unknown-flags',
            new UnknownFlagsController(config, {
                unknownFlagsService,
                openApiService,
            }).router,
        );

        this.route({
            method: 'post',
            path: '/applications/:appName',
            handler: this.createApplication,
            permission: UPDATE_APPLICATION,
            middleware: [
                openApiService.validPath({
                    tags: ['Metrics'],
                    release: { stable: '4.14.0' },
                    operationId: 'createApplication',
                    summary:
                        'Create an application to connect reported metrics',
                    description:
                        'Is used to report usage as well which sdk the application uses',
                    responses: {
                        202: emptyResponse,
                        ...getStandardResponses(400, 401, 403),
                    },
                    requestBody: createRequestSchema('createApplicationSchema'),
                }),
            ],
        });
        this.route({
            method: 'delete',
            path: '/applications/:appName',
            handler: this.deleteApplication,
            permission: UPDATE_APPLICATION,
            acceptAnyContentType: true,
            middleware: [
                openApiService.validPath({
                    tags: ['Metrics'],
                    release: { stable: '4.14.0' },
                    operationId: 'deleteApplication',
                    summary: 'Delete an application',
                    description: `Delete the application specified in the request URL. Returns 200 OK if the application was successfully deleted or if it didn't exist. Returns 400 Bad Request if an API token is linked to the application.`,
                    responses: {
                        200: emptyResponse,
                        ...getStandardResponses(400, 401, 403),
                    },
                }),
            ],
        });
        this.route({
            method: 'get',
            path: '/applications',
            handler: this.getApplications,
            permission: NONE,
            middleware: [
                openApiService.validPath({
                    tags: ['Metrics'],
                    summary: 'Get all applications',
                    description:
                        'Returns all applications registered with Unleash. Applications can be created via metrics reporting or manual creation',
                    parameters: [...applicationsQueryParameters],
                    release: { stable: '4.14.0' },
                    operationId: 'getApplications',
                    responses: {
                        200: createResponseSchema('applicationsSchema'),
                    },
                }),
            ],
        });
        this.route({
            method: 'get',
            path: '/applications/:appName',
            handler: this.getApplication,
            permission: NONE,
            middleware: [
                openApiService.validPath({
                    tags: ['Metrics'],
                    release: { stable: '4.14.0' },
                    operationId: 'getApplication',
                    summary: 'Get application data',
                    description:
                        'Returns data about the specified application (`appName`). The data contains information on the name of the application, sdkVersion (which sdk reported these metrics, typically `unleash-client-node:3.4.1` or `unleash-client-java:7.1.0`), as well as data about how to display this application in a list.',
                    responses: {
                        200: createResponseSchema('applicationSchema'),
                        ...getStandardResponses(404),
                    },
                }),
            ],
        });
        this.route({
            method: 'get',
            path: '/applications/:appName/overview',
            handler: this.getApplicationOverview,
            permission: NONE,
            middleware: [
                openApiService.validPath({
                    tags: ['Metrics'],
                    release: { stable: '5.10.0' },
                    operationId: 'getApplicationOverview',
                    summary: 'Get application overview',
                    description:
                        'Returns an overview of the specified application (`appName`).',
                    responses: {
                        200: createResponseSchema('applicationOverviewSchema'),
                        ...getStandardResponses(404),
                    },
                }),
            ],
        });
        this.route({
            method: 'get',
            path: '/applications/:appName/flags',
            handler: this.getApplicationFlags,
            permission: NONE,
            middleware: [
                openApiService.validPath({
                    tags: ['Metrics'],
                    release: { beta: '8.4.0', stable: '9.0.0' },
                    operationId: 'getApplicationFlags',
                    summary: 'Get the flags an application evaluated',
                    description:
                        'Returns the feature flags the application (`appName`) reported evaluations for in the last 24 hours, with how often each evaluated to enabled and disabled. Flags in projects you cannot access are left out.',
                    parameters: [...applicationFlagsQueryParameters],
                    responses: {
                        200: createResponseSchema('applicationFlagsSchema'),
                        ...getStandardResponses(400, 401, 403),
                    },
                }),
            ],
        });
        this.route({
            method: 'get',
            path: '/instances/:appName/environment/:environment',
            handler: this.getApplicationEnvironmentInstances,
            permission: NONE,
            middleware: [
                openApiService.validPath({
                    tags: ['Metrics'],
                    release: { stable: '5.10.0' },
                    operationId: 'getApplicationEnvironmentInstances',
                    summary: 'Get application environment instances (Last 24h)',
                    description:
                        'Returns an overview of the instances for the given `appName` and `environment` that have received traffic in the last 24 hours.',
                    responses: {
                        200: createResponseSchema(
                            'applicationEnvironmentInstancesSchema',
                        ),
                        ...getStandardResponses(404),
                    },
                }),
            ],
        });
        this.route({
            method: 'get',
            path: '/sdks/outdated',
            handler: this.getOutdatedSdks,
            permission: NONE,
            middleware: [
                openApiService.validPath({
                    tags: ['Metrics'],
                    release: { stable: '5.11.0' },
                    operationId: 'getOutdatedSdks',
                    summary: 'Get outdated SDKs',
                    description:
                        'Returns a list of the outdated SDKS with the applications using them.',
                    responses: {
                        200: createResponseSchema('outdatedSdksSchema'),
                        ...getStandardResponses(404),
                    },
                }),
            ],
        });
    }

    async deprecated(_req: Request, res: Response): Promise<void> {
        res.status(410).json({
            lastHour: {},
            lastMinute: {},
            maturity: 'deprecated',
        });
    }

    async deleteApplication(
        req: Request<{
            appName: string;
        }>,
        res: Response,
    ): Promise<void> {
        const { appName } = req.params;

        await this.clientInstanceService.deleteApplication(appName);
        res.status(200).end();
    }

    async createApplication(
        req: Request<
            {
                appName: string;
            },
            unknown,
            CreateApplicationSchema
        >,
        res: Response,
    ): Promise<void> {
        const input = {
            ...req.body,
            appName: req.params.appName,
        };
        await this.clientInstanceService.createApplication(input);
        res.status(202).end();
    }

    async getApplications(
        req: IAuthRequest,
        res: Response<ApplicationsSchema>,
    ): Promise<void> {
        const { user } = req;
        const {
            normalizedQuery,
            normalizedSortOrder,
            normalizedOffset,
            normalizedLimit,
        } = normalizeQueryParams(req.query, {
            limitDefault: 1000,
            maxLimit: 1000,
        });

        const applications = await this.clientInstanceService.getApplications(
            {
                searchParams: normalizedQuery,
                offset: normalizedOffset,
                limit: normalizedLimit,
                sortBy: req.query.sortBy,
                sortOrder: normalizedSortOrder,
            },
            extractUserIdFromUser(user),
        );
        res.json(
            this.flagResolver.isEnabled('applicationOverview')
                ? await this.withLinkedTokens(applications, user)
                : applications,
        );
    }

    private async withLinkedTokens(
        result: IClientApplications,
        user: IUser,
    ): Promise<ApplicationsSchema> {
        const tokens = await readableApiTokens(
            await this.apiTokenV2Service.getUserDefinedTokens(
                result.applications.map(({ appName }) => appName),
            ),
            user,
            this.accessService,
        );
        const tokensByApp = Map.groupBy(tokens, (token) => token.appName);

        return {
            ...result,
            applications: result.applications.map((application) => ({
                ...application,
                linkedTokens: (tokensByApp.get(application.appName) ?? []).map(
                    ({ environment, expiresAt, projects }) => ({
                        environment,
                        expiresAt: expiresAt?.toISOString() ?? null,
                        projects,
                    }),
                ),
            })),
        };
    }

    async getApplication(
        req: IAuthRequest<{ appName: string }>,
        res: Response<ApplicationSchema>,
    ): Promise<void> {
        const { appName } = req.params;

        const appDetails = await this.clientInstanceService.getApplication(
            appName,
            extractUserIdFromUser(req.user),
        );
        res.json(appDetails);
    }

    async getApplicationFlags(
        req: IAuthRequest<
            { appName: string },
            unknown,
            unknown,
            ApplicationFlagsQueryParameters
        >,
        res: Response<ApplicationFlagsSchema>,
    ): Promise<void> {
        const { environment, query, sortBy, sortOrder, limit, offset } =
            req.query;
        const { normalizedQuery, normalizedOffset, normalizedLimit } =
            normalizeQueryParams(
                {
                    query,
                    limit: Number.isSafeInteger(Number(limit))
                        ? limit
                        : undefined,
                    offset: Number.isSafeInteger(Number(offset))
                        ? offset
                        : undefined,
                },
                { limitDefault: 25, maxLimit: 100 },
            );
        const { flags, total } =
            await this.clientInstanceService.getApplicationFlags(
                req.params.appName,
                extractUserIdFromUser(req.user),
                {
                    environment,
                    searchParams: normalizedQuery,
                    sortBy,
                    sortOrder: sortOrder === 'desc' ? 'desc' : 'asc',
                    limit: normalizedLimit,
                    offset: normalizedOffset,
                },
            );

        this.openApiService.respondWithValidation(
            200,
            res,
            applicationFlagsSchema.$id,
            serializeDates({
                flags,
                total,
                limit: normalizedLimit,
                offset: normalizedOffset,
            }),
        );
    }

    async getApplicationOverview(
        req: IAuthRequest<{ appName: string }>,
        res: Response<ApplicationOverviewSchema>,
    ): Promise<void> {
        const { appName } = req.params;
        const { user } = req;
        const overview =
            await this.clientInstanceService.getApplicationOverview(
                appName,
                extractUserIdFromUser(user),
            );

        this.openApiService.respondWithValidation(
            200,
            res,
            applicationOverviewSchema.$id,
            serializeDates(overview),
        );
    }

    async getOutdatedSdks(_req: Request, res: Response<OutdatedSdksSchema>) {
        const outdatedSdks = await this.clientInstanceService.getOutdatedSdks();

        this.openApiService.respondWithValidation(
            200,
            res,
            outdatedSdksSchema.$id,
            { sdks: outdatedSdks },
        );
    }

    async getApplicationEnvironmentInstances(
        req: Request<{ appName: string; environment: string }>,
        res: Response<ApplicationEnvironmentInstancesSchema>,
    ): Promise<void> {
        const { appName, environment } = req.params;
        const instances =
            await this.clientInstanceService.getRecentApplicationEnvironmentInstances(
                appName,
                environment,
            );

        this.openApiService.respondWithValidation(
            200,
            res,
            applicationEnvironmentInstancesSchema.$id,
            serializeDates({ instances }),
        );
    }
}

export default MetricsController;
