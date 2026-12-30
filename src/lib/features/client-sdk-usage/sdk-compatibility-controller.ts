import type { Request, Response } from 'express';
import Controller from '../../routes/controller.js';
import { NotFoundError } from '../../error/index.js';
import { NONE } from '../../types/permissions.js';
import type { IFlagResolver, IUnleashConfig } from '../../types/index.js';
import type { IUnleashServices } from '../../services/index.js';
import type { OpenApiService } from '../../services/openapi-service.js';
import { createResponseSchema } from '../../openapi/util/create-response-schema.js';
import { getStandardResponses } from '../../openapi/util/standard-responses.js';
import {
    sdkCompatibilitySchema,
    type SdkCompatibilitySchema,
} from '../../openapi/spec/sdk-compatibility-schema.js';
import { serializeDates } from '../../types/serialize-dates.js';
import type { SdkCompatibilityService } from './sdk-compatibility-service.js';

type Params = { projectId: string; featureName: string };

export default class SdkCompatibilityController extends Controller {
    private sdkCompatibilityService: SdkCompatibilityService;

    private openApiService: OpenApiService;

    private flagResolver: IFlagResolver;

    constructor(
        config: IUnleashConfig,
        {
            sdkCompatibilityService,
            openApiService,
        }: Pick<IUnleashServices, 'sdkCompatibilityService' | 'openApiService'>,
    ) {
        super(config);
        this.sdkCompatibilityService = sdkCompatibilityService;
        this.openApiService = openApiService;
        this.flagResolver = config.flagResolver;

        this.route({
            method: 'get',
            path: '/:projectId/features/:featureName/sdk-compatibility',
            handler: this.getSdkCompatibility,
            permission: NONE,
            middleware: [
                openApiService.validPath({
                    tags: ['Features'],
                    release: { alpha: true },
                    operationId: 'getSdkCompatibility',
                    summary: 'Applications that cannot evaluate a flag',
                    description:
                        'For each environment of the flag, lists the client specification capabilities the flag uses there, and the applications seen in that environment and project whose SDK cannot evaluate them.',
                    responses: {
                        200: createResponseSchema('sdkCompatibilitySchema'),
                        ...getStandardResponses(401, 403, 404),
                    },
                }),
            ],
        });
    }

    async getSdkCompatibility(
        req: Request<Params>,
        res: Response<SdkCompatibilitySchema>,
    ): Promise<void> {
        if (!this.flagResolver.isEnabled('sdkCompatibilityWarnings')) {
            throw new NotFoundError();
        }
        const { projectId, featureName } = req.params;
        const compatibilityByEnvironment =
            await this.sdkCompatibilityService.getCompatibilityForFeature(
                featureName,
                projectId,
            );
        if (!compatibilityByEnvironment) {
            throw new NotFoundError(
                `Could not find feature flag "${featureName}" in project "${projectId}".`,
            );
        }
        this.openApiService.respondWithValidation(
            200,
            res,
            sdkCompatibilitySchema.$id,
            serializeDates({ environments: compatibilityByEnvironment }),
        );
    }
}
