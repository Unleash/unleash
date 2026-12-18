import {
    type IRouter,
    Router,
    type Request,
    type Response,
    type RequestHandler,
} from 'express';
import type { Logger } from '../logger.js';
import {
    ADMIN,
    CREATE_PROJECT_API_TOKEN,
    type IApiUser,
    type IAuditUser,
    type IFlagResolver,
    type IUnleashConfig,
    type IUser,
    NONE,
    READ_PROJECT_API_TOKEN,
} from '../types/index.js';
import { handleErrors } from './util.js';
import requireContentType from '../middleware/content_type_checker.js';
import { ForbiddenError, PermissionError } from '../error/index.js';
import { fromOpenApiValidationErrors } from '../error/bad-data-error.js';
import { storeRequestedRoute } from '../middleware/response-time-metrics.js';
import type { AuditMiddleware } from '../middleware/audit-middleware.js';
import { removedOperation } from '../services/openapi-service.js';

type IRequestHandler<P = any, ResBody = any, ReqBody = any, ReqQuery = any> = (
    req: Request<P, ResBody, ReqBody, ReqQuery>,
    res: Response<ResBody>,
) => Promise<void> | void;

type Permission = string | string[];

type RouteMiddleware = RequestHandler | RequestHandler[];

type PermissionName<P extends Permission> = P extends string[] ? P[number] : P;

// checkPermission skips NONE. Every other permission reaches req.checkRbac, which refuses a request without a user.
// Distributes over P, so a permission that may be NONE (`cond ? NONE : ADMIN`) yields boolean, not true.
type RequiresUser<P extends Permission> = P extends unknown
    ? string extends PermissionName<P>
        ? false
        : [Exclude<PermissionName<P>, typeof NONE>] extends [never]
          ? false
          : true
    : never;

// `0 extends 1 & X` detects an `any` middleware, which would otherwise match AuditMiddleware.
// Distributes over M, so a list that may lack the audit middleware (`cond ? [audit] : []`) doesn't yield audit.
type AuditFrom<M extends RouteMiddleware[]> = M extends unknown
    ? 0 extends 1 & M[number]
        ? unknown
        : [Extract<M[number], AuditMiddleware>] extends [never]
          ? unknown
          : { audit: IAuditUser }
    : never;

// Derived from the same permission and middleware that install the checks at runtime, so a handler can't be typed
// with more than its route provides (enforced under strictFunctionTypes).
// The audit middleware skips requests without a user, so audit is only guaranteed alongside one.
// The global /api/admin audit middleware isn't visible here. Listing it on such a route would run it twice.
type RouteRequest<P extends Permission, M extends RouteMiddleware[]> = Request<
    any,
    any,
    any,
    any
> &
    (RequiresUser<P> extends true
        ? { user: IUser | IApiUser } & AuditFrom<M>
        : unknown);

type RouteHandler<Req> = (req: Req, res: Response) => Promise<void> | void;

interface IRouteOptionsBase<P extends Permission, M extends RouteMiddleware[]> {
    path: string;
    permission: P;
    middleware?: M;
    handler: RouteHandler<RouteRequest<P, M>>;
    acceptedContentTypes?: string[];
}

interface IRouteOptionsGet<P extends Permission, M extends RouteMiddleware[]>
    extends IRouteOptionsBase<P, M> {
    method: 'get';
}

interface IRouteOptionsNonGet<P extends Permission, M extends RouteMiddleware[]>
    extends IRouteOptionsBase<P, M> {
    method: 'post' | 'put' | 'patch' | 'delete';
    acceptAnyContentType?: boolean;
}

type IRouteOptions<P extends Permission, M extends RouteMiddleware[]> =
    | IRouteOptionsNonGet<P, M>
    | IRouteOptionsGet<P, M>;

// Routes with these permissions hand out a credential without the MCP type, or act as admin.
const PERMISSIONS_REFUSED_TO_MCP_TOKENS = [
    ADMIN,
    READ_PROJECT_API_TOKEN,
    CREATE_PROJECT_API_TOKEN,
];

const checkPermission =
    (permission: Permission = [], flagResolver: IFlagResolver) =>
    async (req, res, next) => {
        const permissions = (
            Array.isArray(permission) ? permission : [permission]
        ).filter((p) => p !== NONE);

        if (!permissions.length) {
            return next();
        }
        const user: IUser | undefined = req.user;
        const refused = permissions.find((p) =>
            PERMISSIONS_REFUSED_TO_MCP_TOKENS.includes(p),
        );
        if (
            refused &&
            user?.accountToken?.type === 'mcp' &&
            flagResolver.isEnabled('restrictMcpToken')
        ) {
            return res
                .status(403)
                .json(
                    new ForbiddenError(
                        `A token from MCP sign-in cannot perform actions that need the ${refused} permission. Sign in to Unleash and do it there.`,
                    ),
                )
                .end();
        }
        let allowed: boolean;
        try {
            allowed =
                Boolean(req.checkRbac) && (await req.checkRbac(permissions));
        } catch (error) {
            return next(error);
        }
        if (allowed) {
            return next();
        }
        return res.status(403).json(new PermissionError(permissions)).end();
    };

const checkPrivateProjectPermissions = () => async (req, res, next) => {
    if (
        !req.checkPrivateProjectPermissions ||
        (await req.checkPrivateProjectPermissions())
    ) {
        return next();
    }
    return res.status(404).end();
};

const openAPIValidationMiddleware = async (err, req, res, next) => {
    if (err?.status && err.validationErrors) {
        const apiError = fromOpenApiValidationErrors(req, err.validationErrors);

        res.status(apiError.statusCode).json(apiError);
    } else {
        next(err);
    }
};

/**
 * Base class for Controllers to standardize binding to express Router.
 *
 * This class will take care of the following:
 * - try/catch inside RequestHandler
 * - await if the RequestHandler returns a promise.
 * - access control
 */
export default class Controller {
    private ownLogger: Logger;

    app: IRouter;

    config: IUnleashConfig;

    constructor(config: IUnleashConfig) {
        this.ownLogger = config.getLogger(
            `controller/${this.constructor.name}`,
        );
        this.app = Router();
        this.config = config;
    }

    private useRouteErrorHandler<Req extends Request>(
        handler: RouteHandler<Req>,
    ): RequestHandler {
        return async (req: Request, res: Response) => {
            try {
                // Req describes what the checks installed before this handler guarantee.
                await handler(req as Req, res);
            } catch (error) {
                handleErrors(res, this.ownLogger, error);
            }
        };
    }

    private useRouteMiddleware<
        P extends Permission,
        M extends RouteMiddleware[],
    >(options: IRouteOptions<P, M>): RequestHandler[] {
        const { acceptedContentTypes = [] } = options;
        const middleware = (options.middleware ?? []).flat();

        return options.method === 'get' || options.acceptAnyContentType
            ? middleware
            : [requireContentType(...acceptedContentTypes), ...middleware];
    }

    route<const P extends Permission, const M extends RouteMiddleware[] = []>(
        options: IRouteOptions<P, M>,
    ): void {
        const middleware: RequestHandler[] = (options.middleware ?? []).flat();
        if (middleware.includes(removedOperation)) {
            return;
        }

        this.app[options.method](
            options.path,
            storeRequestedRoute,
            this.useRouteMiddleware(options),
            checkPermission(options.permission, this.config.flagResolver),
            checkPrivateProjectPermissions(),
            this.useRouteErrorHandler(options.handler.bind(this)),
        );

        this.app.use(options.path, openAPIValidationMiddleware);
    }

    get(
        path: string,
        handler: IRequestHandler,
        permission: Permission = NONE,
    ): void {
        this.route({
            method: 'get',
            path,
            handler,
            permission,
        });
    }

    post(
        path: string,
        handler: IRequestHandler,
        permission: Permission = NONE,
        ...acceptedContentTypes: string[]
    ): void {
        this.route({
            method: 'post',
            path,
            handler,
            permission,
            acceptedContentTypes,
        });
    }

    put(
        path: string,
        handler: IRequestHandler,
        permission: Permission = NONE,
        ...acceptedContentTypes: string[]
    ): void {
        this.route({
            method: 'put',
            path,
            handler,
            permission,
            acceptedContentTypes,
        });
    }

    patch(
        path: string,
        handler: IRequestHandler,
        permission: Permission = NONE,
        ...acceptedContentTypes: string[]
    ): void {
        this.route({
            method: 'patch',
            path,
            handler,
            permission,
            acceptedContentTypes,
        });
    }

    delete(
        path: string,
        handler: IRequestHandler,
        permission: Permission = NONE,
    ): void {
        this.route({
            method: 'delete',
            path,
            handler,
            permission,
            acceptAnyContentType: true,
        });
    }

    fileupload(
        path: string,
        filehandler: IRequestHandler,
        handler: Function,
        permission: Permission = NONE,
    ): void {
        this.app.post(
            path,
            storeRequestedRoute,
            checkPermission(permission, this.config.flagResolver),
            checkPrivateProjectPermissions(),
            filehandler.bind(this),
            this.useRouteErrorHandler(handler.bind(this)),
        );
    }

    use(path: string, router: IRouter): void {
        this.app.use(path, router);
    }

    useWithMiddleware(path: string, router: IRouter, middleware: any): void {
        this.app.use(path, middleware, router);
    }

    get router(): IRouter {
        return this.app;
    }
}
