import openapi, { type IExpressOpenApi } from '@wesleytodd/openapi';
import type { Express, RequestHandler, Response } from 'express';
import type { OpenAPIV3 } from 'openapi-types';
import type { IUnleashConfig } from '../types/option.js';
import {
    createOpenApiSchema,
    type JsonSchemaProps,
    removeJsonSchemaProps,
    type SchemaId,
} from '../openapi/index.js';
import type { ApiOperation } from '../openapi/util/api-operation.js';
import type { Logger } from '../logger.js';
import { validateSchema } from '../openapi/validate.js';
import type { IFlagResolver } from '../types/index.js';
import {
    calculateStability,
    hasReached,
} from '../openapi/util/api-stability.js';
import {
    BODYLESS_REQUEST_BODY_DROPPED,
    BODYLESS_REQUEST_BODY_DROPPED_BAD_REQUEST,
    BODYLESS_REQUEST_BODY_DROPPED_SERVER_ERROR,
} from '../features/metrics/impact/define-impact-metrics.js';

const hasContent = (body: unknown): boolean =>
    typeof body === 'object' && body !== null
        ? Object.keys(body).length > 0
        : body !== undefined && body !== null;

export const removedOperation: RequestHandler = (_req, _res, next) =>
    next('route');

const getStabilityLevel = (operation: unknown): string | undefined => {
    if (!operation || typeof operation !== 'object') {
        return undefined;
    }

    return (
        operation as OpenAPIV3.OperationObject & {
            'x-stability-level'?: string;
        }
    )['x-stability-level'];
};
type OpenApiDocument = OpenAPIV3.Document;
type OpenApiMiddleware = IExpressOpenApi & {
    document: OpenApiDocument;
    generateDocument: (
        baseDocument: OpenApiDocument,
        router?: unknown,
        basePath?: string,
    ) => OpenApiDocument;
};

export class OpenApiService {
    private readonly config: IUnleashConfig;

    private readonly logger: Logger;

    private readonly api: OpenApiMiddleware;

    private readonly isDevelopment = process.env.NODE_ENV === 'development';

    private flagResolver: IFlagResolver;

    constructor(config: IUnleashConfig) {
        this.config = config;
        this.flagResolver = config.flagResolver;
        this.logger = config.getLogger('openapi-service.ts');

        this.api = openapi(
            this.docsPath(),
            createOpenApiSchema(config.server),
            {
                coerce: true,
                extendRefs: true,
                basePath: config.server.baseUriPath,
            },
        ) as OpenApiMiddleware;
    }

    validPath(op: ApiOperation): RequestHandler | RequestHandler[] {
        // extract enterpriseOnly and release to avoid leaking into the OpenAPI spec
        const { enterpriseOnly, release, ...openapiSpec } = op;
        const { baseUriPath = '' } = this.config.server ?? {};
        const openapiStaticAssets = `${baseUriPath}/openapi-static`;

        const currentVersion = this.api.document.info.version;
        if (hasReached(release.removed, currentVersion)) {
            if (this.isDevelopment) {
                this.logger.warn(
                    `${op.operationId} was scheduled for removal in Unleash ${release.removed} and is no longer served. Delete it.`,
                );
            }
            return removedOperation;
        }

        const stability = calculateStability(release, currentVersion);
        const summaryWithStability =
            stability !== 'stable' && openapiSpec.summary
                ? `[${stability.toUpperCase()}] ${openapiSpec.summary}`
                : openapiSpec.summary;
        const stabilityBadge =
            stability !== 'stable'
                ? `**[${stability.toUpperCase()}]** This API is in ${stability} state, which means it may change or be removed in the future.
            `
                : '';
        const enterpriseBadge = enterpriseOnly
            ? `![Unleash Enterprise](${openapiStaticAssets}/Enterprise.svg) **Enterprise feature**

            `
            : '';

        const deprecated = hasReached(release.deprecated, currentVersion);
        const deprecationNotice = deprecated
            ? `**Deprecated** since Unleash ${release.deprecated}. Scheduled for removal in Unleash ${release.removed}.${release.replacedBy ? ` Replaced by ${release.replacedBy}.` : ''}

            `
            : '';

        const failDeprecated = deprecated && this.isDevelopment;

        if (failDeprecated) {
            return (req, res, _next) => {
                this.logger.warn(
                    `Deprecated endpoint: ${op.operationId} at ${req.path}`,
                );
                return res.status(410).json({
                    message: `The endpoint ${op.operationId} at ${req.path} is deprecated and should not be used.`,
                });
            };
        }
        const validator = this.api.validPath({
            ...openapiSpec,
            ...(deprecated && { deprecated: true }),
            summary: summaryWithStability,
            'x-stability-level': stability,
            description:
                `${enterpriseBadge}${stabilityBadge}${deprecationNotice}${op.description}`.replaceAll(
                    /\n\s*/g,
                    '\n\n',
                ),
        });
        if (stability === 'alpha' || openapiSpec.requestBody) {
            return validator;
        }

        const withoutBody: RequestHandler = (req, res, next) => {
            if (
                this.flagResolver.isEnabled('stripBodiesFromBodylessRequests')
            ) {
                if (hasContent(req.body)) {
                    this.flagResolver.impactMetrics?.incrementCounter(
                        BODYLESS_REQUEST_BODY_DROPPED,
                    );
                    res.once('finish', () =>
                        this.countFailureAfterDroppedBody(res.statusCode),
                    );
                }
                req.body = {};
            }
            next();
        };
        return [withoutBody, validator];
    }

    private countFailureAfterDroppedBody(statusCode: number): void {
        if (statusCode >= 500) {
            this.flagResolver.impactMetrics?.incrementCounter(
                BODYLESS_REQUEST_BODY_DROPPED_SERVER_ERROR,
            );
        } else if (statusCode === 400) {
            this.flagResolver.impactMetrics?.incrementCounter(
                BODYLESS_REQUEST_BODY_DROPPED_BAD_REQUEST,
            );
        }
    }

    useDocs(app: Express): void {
        // Serve a filtered OpenAPI document that hides alpha endpoints from Swagger UI.
        app.get(`${this.docsPath()}.json`, (req, res, next) => {
            try {
                const doc = this.api.generateDocument(
                    this.api.document,
                    req.app._router || req.app.router,
                    this.config.server.baseUriPath,
                );
                res.json(
                    this.isDevelopment ? doc : this.removeAlphaOperations(doc),
                );
            } catch (error) {
                next(error);
            }
        });

        app.use(this.api);
        app.use(this.docsPath(), this.api.swaggerui());
    }

    // Remove operations explicitly marked as alpha to keep them out of the rendered docs.
    private removeAlphaOperations(doc: OpenApiDocument): OpenApiDocument {
        if (!doc?.paths) {
            return doc;
        }

        const filteredPaths: OpenAPIV3.PathsObject = {};
        for (const [path, methods] of Object.entries(doc.paths)) {
            if (!methods) {
                continue;
            }

            const entries = Object.entries(methods).filter(
                ([, operation]) => getStabilityLevel(operation) !== 'alpha',
            );

            if (entries.length > 0) {
                filteredPaths[path] = Object.fromEntries(
                    entries,
                ) as OpenAPIV3.PathItemObject;
            }
        }

        return { ...doc, paths: filteredPaths };
    }

    docsPath(): string {
        const { baseUriPath = '' } = this.config.server ?? {};
        return `${baseUriPath}/docs/openapi`;
    }

    registerCustomSchemas<T extends JsonSchemaProps>(
        schemas: Record<string, T>,
    ): void {
        Object.entries(schemas).forEach(([name, schema]) => {
            this.api.schema(name, removeJsonSchemaProps(schema));
        });
    }

    respondWithValidation<T, S = SchemaId>(
        status: number,
        res: Response<T>,
        schema: SchemaId,
        data: T,
        headers: { [header: string]: string } = Object.create(null),
    ): void {
        this.validateResponse<T, S>(schema, data, res.req?.originalUrl || '');

        Object.entries(headers).forEach(([header, value]) => {
            res.header(header, value);
        });

        res.status(status).json(data);
    }

    validateResponse<T, S = SchemaId>(
        schema: SchemaId,
        data: T,
        logContext = '',
    ): void {
        const errors = validateSchema<S>(schema, data);

        if (errors) {
            this.logger.debug(`Invalid response for ${logContext}:`, errors);
            if (this.flagResolver.isEnabled('strictSchemaValidation')) {
                throw new Error(JSON.stringify(errors, null, 4));
            }
        }
    }

    serializeWithValidation<T, S = SchemaId>(
        schema: SchemaId,
        data: T,
    ): Buffer {
        this.validateResponse<T, S>(schema, data);
        return Buffer.from(JSON.stringify(data));
    }
}
