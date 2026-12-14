import type { Response } from 'express';
import Controller from '../routes/controller.js';
import type { IAuthRequest } from '../routes/unleash-types.js';
import type { IUnleashConfig } from '../types/index.js';
import type { OpenApiService, IUnleashServices } from '../services/index.js';
import {
    CREATE_ADDON,
    NONE,
    UPDATE_ADDON,
    UPDATE_PROJECT_ADDON,
} from '../types/permissions.js';
import PermissionError from '../error/permission-error.js';
import BadDataError from '../error/bad-data-error.js';
import NotFoundError from '../error/notfound-error.js';
import {
    type ISlackAppPendingConnection,
    type SlackAppCallbackBody,
    SlackAppInstallError,
} from './slack-app-integration-service.js';
import slackAppDefinition from './slack-app-definition.js';
import { createRequestSchema } from '../openapi/util/create-request-schema.js';
import { createResponseSchema } from '../openapi/util/create-response-schema.js';
import { getStandardResponses } from '../openapi/util/standard-responses.js';
import {
    type SlackAppChannelsSchema,
    slackAppChannelsSchema,
} from '../openapi/spec/slack-app-channels-schema.js';
import type { SlackAppTokenChannelsSchema } from '../openapi/spec/slack-app-token-channels-schema.js';

type NoParams = Record<string, never>;

type GetChannelsParams = { integrationId: string };

type InstallQuery = {
    parameters?: Record<string, unknown>;
    project?: unknown;
    unleashUrl?: unknown;
};

const PERMISSIONS = [UPDATE_PROJECT_ADDON, CREATE_ADDON];

const integrationsPath = (project: string | undefined): string =>
    project
        ? `/projects/${encodeURIComponent(project)}/settings/integrations`
        : '/integrations';

const errorPath = (project: string | undefined, errorMsg: string): string =>
    `${integrationsPath(project)}/create/slack-app?${new URLSearchParams({ errorMsg })}`;

export class SlackAppIntegrationController extends Controller {
    private slackAppIntegrationService: IUnleashServices['slackAppIntegrationService'];

    private accessService: IUnleashServices['accessService'];

    private privateProjectChecker: IUnleashServices['privateProjectChecker'];

    private addonService: IUnleashServices['addonService'];

    private openApiService: OpenApiService;

    private baseUriPath: string;

    constructor(
        config: IUnleashConfig,
        {
            slackAppIntegrationService,
            accessService,
            privateProjectChecker,
            addonService,
            openApiService,
        }: Pick<
            IUnleashServices,
            | 'slackAppIntegrationService'
            | 'accessService'
            | 'privateProjectChecker'
            | 'addonService'
            | 'openApiService'
        >,
    ) {
        super(config);
        this.slackAppIntegrationService = slackAppIntegrationService;
        this.accessService = accessService;
        this.privateProjectChecker = privateProjectChecker;
        this.addonService = addonService;
        this.openApiService = openApiService;
        this.baseUriPath = config.server.baseUriPath;

        this.get('/install', this.startInstall, NONE);
        this.post('/callback', this.completeInstall, NONE);

        this.route({
            method: 'post',
            path: '/token-channels',
            handler: this.getChannels,
            permission: NONE,
            middleware: [
                openApiService.validPath({
                    tags: ['Addons'],
                    release: { alpha: true },
                    operationId: 'getSlackAppChannels',
                    summary: 'List the Slack channels the bot can see',
                    description:
                        'Lists the channels the provided Slack bot token can see.',
                    requestBody: createRequestSchema(
                        'slackAppTokenChannelsSchema',
                    ),
                    responses: {
                        200: createResponseSchema(slackAppChannelsSchema.$id),
                        ...getStandardResponses(400, 401, 403, 404),
                    },
                }),
            ],
        });

        this.route({
            method: 'get',
            path: '/:integrationId/token-channels',
            handler: this.getIntegrationChannels,
            permission: NONE,
            middleware: [
                openApiService.validPath({
                    tags: ['Addons'],
                    release: { alpha: true },
                    operationId: 'getIntegrationChannels',
                    summary: 'List the Slack channels the bot can see',
                    description:
                        'Lists the channels the App for Slack bot token of a saved integration can see.',
                    responses: {
                        200: createResponseSchema(slackAppChannelsSchema.$id),
                        ...getStandardResponses(400, 401, 403, 404),
                    },
                }),
            ],
        });
    }

    async startInstall(
        req: IAuthRequest<NoParams, unknown, unknown, InstallQuery>,
        res: Response,
    ): Promise<void> {
        const { project, parameters = {}, unleashUrl } = req.query;
        if (project !== undefined && typeof project !== 'string') {
            throw new BadDataError('project must be a single project id.');
        }

        try {
            const site = req.get('sec-fetch-site');
            this.verifyStartedHere(site);
            await this.verifyPermissions(req.user, project);

            const { connectUrl, connection } =
                await this.slackAppIntegrationService.startInstall(
                    parameters,
                    project,
                    this.unleashUrlFromPage(site, unleashUrl),
                );
            req.session.slackAppInstall = connection;

            res.redirect(connectUrl);
        } catch (error) {
            if (!(error instanceof SlackAppInstallError)) {
                throw error;
            }

            res.redirect(
                `${this.baseUriPath}${errorPath(project, error.message)}`,
            );
        }
    }

    async completeInstall(
        req: IAuthRequest<NoParams, unknown, SlackAppCallbackBody>,
        res: Response<{ path: string }>,
    ): Promise<void> {
        let connection: ISlackAppPendingConnection | undefined =
            req.session.slackAppInstall;
        delete req.session.slackAppInstall;

        try {
            connection = this.slackAppIntegrationService.verifyConnection(
                connection,
                req.body.state,
            );
            await this.verifyPermissions(req.user, connection.projectId);

            const integrationId =
                await this.slackAppIntegrationService.completeInstall(
                    connection,
                    req.body,
                    req.audit,
                );

            res.json({
                path: `${integrationsPath(connection.projectId)}/edit/${integrationId}`,
            });
        } catch (error) {
            if (!(error instanceof SlackAppInstallError)) {
                throw error;
            }

            res.json({ path: errorPath(connection?.projectId, error.message) });
        }
    }

    async getChannels(
        req: IAuthRequest<unknown, unknown, SlackAppTokenChannelsSchema>,
        res: Response<SlackAppChannelsSchema>,
    ): Promise<void> {
        const { accessToken, projectId } = req.body;
        await this.verifyUpdatePermissions(
            req.user,
            projectId ? [projectId] : [],
        );

        if (!accessToken) {
            throw new BadDataError(
                'accessToken is required to list channels for a new integration.',
            );
        }

        const channels =
            await this.slackAppIntegrationService.listChannels(accessToken);

        this.openApiService.respondWithValidation(
            200,
            res,
            slackAppChannelsSchema.$id,
            { channels },
        );
    }

    async getIntegrationChannels(
        req: IAuthRequest<GetChannelsParams, unknown, unknown>,
        res: Response<SlackAppChannelsSchema>,
    ): Promise<void> {
        const integrationId = Number(req.params.integrationId);
        if (!Number.isInteger(integrationId)) {
            throw new BadDataError('integrationId must be a number.');
        }

        const addon = await this.addonService.getAddon(integrationId);
        if (addon.provider !== slackAppDefinition.name) {
            throw new NotFoundError();
        }
        await this.verifyUpdatePermissions(req.user, addon.projects);

        const channels =
            await this.slackAppIntegrationService.fetchIntegrationChannels(
                integrationId,
            );

        this.openApiService.respondWithValidation(
            200,
            res,
            slackAppChannelsSchema.$id,
            { channels },
        );
    }

    private async verifyUpdatePermissions(
        user: IAuthRequest['user'],
        projects: string[] = [],
    ): Promise<void> {
        const permissions = [CREATE_ADDON, UPDATE_ADDON];
        if (await this.accessService.hasPermission(user, permissions)) {
            return;
        }

        const projectAccess = await Promise.all(
            projects.map((project) =>
                this.accessService.hasPermission(
                    user,
                    [UPDATE_PROJECT_ADDON],
                    project,
                ),
            ),
        );
        if (projects.length === 0 || !projectAccess.every(Boolean)) {
            throw new PermissionError([...permissions, UPDATE_PROJECT_ADDON]);
        }
    }

    // Browsers too old to send Sec-Fetch-Site are let through.
    private verifyStartedHere(site: string | undefined): void {
        if (site !== undefined && site !== 'same-origin') {
            throw new SlackAppInstallError(
                'Start Install & connect from the integration form in Unleash.',
            );
        }
    }

    private unleashUrlFromPage(
        site: string | undefined,
        unleashUrl: unknown,
    ): string | undefined {
        return site === 'same-origin' && typeof unleashUrl === 'string'
            ? unleashUrl
            : undefined;
    }

    private async verifyPermissions(
        user: IAuthRequest['user'],
        project?: string,
    ): Promise<void> {
        if (
            !(await this.accessService.hasPermission(
                user,
                PERMISSIONS,
                project,
            ))
        ) {
            throw new PermissionError(PERMISSIONS);
        }

        if (
            project &&
            !(await this.privateProjectChecker.hasAccessToProject(
                user.id,
                project,
            ))
        ) {
            throw new NotFoundError();
        }
    }
}
