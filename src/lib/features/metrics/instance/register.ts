import type { Response } from 'express';
import { extractClientIp } from '../../../util/extract-user.js';
import Controller from '../../../routes/controller.js';
import type { IFlagResolver } from '../../../types/index.js';
import type { IUnleashConfig } from '../../../types/option.js';
import type { Logger } from '../../../logger.js';
import type ClientInstanceService from './instance-service.js';
import type { IAuthRequest, IUser } from '../../../types/index.js';
import ApiUser, { type IApiUser } from '../../../types/api-user.js';
import { ALL } from '../../../types/models/api-token.js';
import { NONE } from '../../../types/permissions.js';
import type {
    IUnleashServices,
    OpenApiService,
} from '../../../services/index.js';
import { emptyResponse } from '../../../openapi/util/standard-responses.js';
import { createRequestSchema } from '../../../openapi/util/create-request-schema.js';
import type { ClientApplicationSchema } from '../../../openapi/spec/client-application-schema.js';
import version from '../../../util/version.js';

export default class RegisterController extends Controller {
    logger: Logger;

    clientInstanceService: ClientInstanceService;

    openApiService: OpenApiService;

    flagResolver: IFlagResolver;

    constructor(
        {
            clientInstanceService,
            openApiService,
        }: Pick<IUnleashServices, 'clientInstanceService' | 'openApiService'>,
        config: IUnleashConfig,
    ) {
        super(config);
        this.logger = config.getLogger('/api/client/register');
        this.clientInstanceService = clientInstanceService;
        this.openApiService = openApiService;
        this.flagResolver = config.flagResolver;

        this.route({
            method: 'post',
            path: '',
            handler: this.registerClientApplication,
            permission: NONE,
            middleware: [
                openApiService.validPath({
                    tags: ['Client'],
                    summary: 'Register a client SDK',
                    description:
                        'Register a client SDK with Unleash. SDKs call this endpoint on startup to tell Unleash about their existence. Used to track custom strategies in use as well as SDK versions.',
                    release: { stable: '4.14.0' },
                    operationId: 'registerClientApplication',
                    requestBody: createRequestSchema('clientApplicationSchema'),
                    responses: { 202: emptyResponse },
                }),
            ],
        });
    }

    private resolveEnvironment(user: IUser | IApiUser) {
        if (user instanceof ApiUser) {
            if (user.environment !== ALL) {
                return user.environment;
            }
        }
        return 'default';
    }

    private resolveProject(user: IUser | IApiUser) {
        if (user instanceof ApiUser) {
            return user.projects;
        }
        return ['default'];
    }

    async registerClientApplication(
        req: IAuthRequest<unknown, void, ClientApplicationSchema>,
        res: Response<void>,
    ): Promise<void> {
        const { body: data, user } = req;
        if (data.appName === '') {
            res.status(400).end();
            return;
        }
        const clientIp = extractClientIp(req);
        const environment = this.resolveEnvironment(user); // derived from the API token only
        data.projects = this.resolveProject(user);
        const registration =
            user instanceof ApiUser && user.appName
                ? { ...data, appName: user.appName }
                : data;

        await this.clientInstanceService.registerBackendClient(
            registration,
            clientIp,
            environment,
        );
        res.header('X-Unleash-Version', version).status(202).end();
    }
}
