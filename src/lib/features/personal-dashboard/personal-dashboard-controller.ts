import {
    type IUnleashConfig,
    NONE,
    serializeDates,
} from '../../types/index.js';
import type { IUnleashServices, OpenApiService } from '../../services/index.js';
import {
    createResponseSchema,
    getStandardResponses,
    personalDashboardSchema,
    type PersonalDashboardSchema,
} from '../../openapi/index.js';
import Controller from '../../routes/controller.js';
import type { Response } from 'express';
import type { IAuthRequest } from '../../routes/unleash-types.js';
import type { PersonalDashboardService } from './personal-dashboard-service.js';
import {
    personalDashboardProjectDetailsSchema,
    type PersonalDashboardProjectDetailsSchema,
} from '../../openapi/spec/personal-dashboard-project-details-schema.js';

export default class PersonalDashboardController extends Controller {
    private openApiService: OpenApiService;

    private personalDashboardService: PersonalDashboardService;

    constructor(
        config: IUnleashConfig,
        {
            openApiService,
            personalDashboardService,
        }: Pick<
            IUnleashServices,
            'openApiService' | 'personalDashboardService'
        >,
    ) {
        super(config);
        this.openApiService = openApiService;
        this.personalDashboardService = personalDashboardService;

        // todo(v9): Remove both personal-dashboard endpoints.
        // In 8.5.0+, once recent-flags is beta, mark both operations deprecated: true
        // and name their replacements in the descriptions before removal.
        // https://linear.app/unleash/issue/SA-1233/clean-up
        this.route({
            method: 'get',
            path: '',
            handler: this.getPersonalDashboard,
            permission: NONE,
            middleware: [
                openApiService.validPath({
                    tags: ['Projects'],
                    release: { beta: '7', stable: '8' },
                    summary: 'Get personal dashboard',
                    description:
                        'Return all projects and flags that are relevant to the user.',
                    operationId: 'getPersonalDashboard',
                    responses: {
                        200: createResponseSchema('personalDashboardSchema'),
                        ...getStandardResponses(401, 403, 404),
                    },
                }),
            ],
        });

        this.route({
            method: 'get',
            path: '/:projectId',
            handler: this.getPersonalDashboardProjectDetails,
            permission: NONE,
            middleware: [
                openApiService.validPath({
                    tags: ['Projects'],
                    release: { beta: '7', stable: '8' },
                    summary: 'Get personal project details',
                    description:
                        'Return personal dashboard project events, owners, user roles and onboarding status',
                    operationId: 'getPersonalDashboardProjectDetails',
                    responses: {
                        200: createResponseSchema(
                            'personalDashboardProjectDetailsSchema',
                        ),
                        ...getStandardResponses(401, 403, 404),
                    },
                }),
            ],
        });
    }

    async getPersonalDashboard(
        req: IAuthRequest,
        res: Response<PersonalDashboardSchema>,
    ): Promise<void> {
        const user = req.user;

        const [flags, projects, projectOwners, admins] = await Promise.all([
            this.personalDashboardService.getPersonalFeatures(user.id),
            this.personalDashboardService.getPersonalProjects(user.id),
            this.personalDashboardService.getProjectOwners(user.id),
            this.personalDashboardService.getAdmins(),
        ]);

        this.openApiService.respondWithValidation(
            200,
            res,
            personalDashboardSchema.$id,
            { projects, flags, projectOwners, admins },
        );
    }

    async getPersonalDashboardProjectDetails(
        req: IAuthRequest<{ projectId: string }>,
        res: Response<PersonalDashboardProjectDetailsSchema>,
    ): Promise<void> {
        const user = req.user;

        const projectDetails =
            await this.personalDashboardService.getPersonalProjectDetails(
                user.id,
                req.params.projectId,
            );

        this.openApiService.respondWithValidation(
            200,
            res,
            personalDashboardProjectDetailsSchema.$id,
            serializeDates({
                ...projectDetails,
            }),
        );
    }
}
