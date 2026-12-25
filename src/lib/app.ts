import express, { type Application, type RequestHandler } from 'express';
import compression from 'compression';
import favicon from 'serve-favicon';
import cookieParser from 'cookie-parser';
import path from 'path';
import errorHandler from 'errorhandler';
import {
    responseTimeMetrics,
    corsOriginMiddleware,
} from './middleware/index.js';
import rbacMiddleware from './middleware/rbac-middleware.js';
import { apiAccessMiddleware } from './middleware/api-token-middleware.js';
import type { IUnleashServices } from './services/index.js';
import { IAuthType, type IUnleashConfig } from './types/option.js';
import type { IUnleashStores } from './types/index.js';

import IndexRouter from './routes/index.js';

import requestLogger from './middleware/request-logger.js';
import demoAuthentication from './middleware/demo-authentication.js';
import ossAuthentication from './middleware/oss-authentication.js';
import noAuthentication, {
    noApiToken,
} from './middleware/no-authentication.js';
import secureHeaders from './middleware/secure-headers.js';
import { sessionContextMiddleware } from './middleware/session-context.js';
import { sessionTimeoutMiddleware } from './middleware/session-timeout-middleware.js';

import { loadIndexHTML, findPublicFolder } from './util/index.js';
import patMiddleware from './middleware/pat-middleware.js';
import type { Knex } from 'knex';
import maintenanceMiddleware from './features/maintenance/maintenance-middleware.js';
import { unless } from './middleware/unless-middleware.js';
import { catchAllErrorHandler } from './middleware/catch-all-error-handler.js';
import NotFoundError from './error/notfound-error.js';
import { bearerTokenMiddleware } from './middleware/bearer-token-middleware.js';
import { auditAccessMiddleware } from './middleware/index.js';
import { originMiddleware } from './middleware/origin-middleware.js';
import { userTokenClientApiLogger } from './middleware/user-token-client-api-logger-middleware.js';
import backendApiAccessMiddleware from './middleware/backend-token-middleware.js';
import frontendApiAccessMiddleware from './middleware/frontend-token-middleware.js';
import { createRateLimitMiddleware } from './middleware/rate-limit-middleware.js';

export const normalizeUrlPath = (url: string): string => {
    const queryIndex = url.indexOf('?');
    const path = queryIndex === -1 ? url : url.slice(0, queryIndex);
    const query = queryIndex === -1 ? '' : url.slice(queryIndex);

    return path.replace(/\/+/g, '/') + query;
};

export default async function getApp(
    config: IUnleashConfig,
    stores: IUnleashStores,
    services: IUnleashServices,
    unleashSession?: RequestHandler,
    db?: Knex,
): Promise<Application> {
    const metricsLimitKb = config.server.clientMetricsRequestBodyLimitKb;
    if (
        !Number.isInteger(metricsLimitKb) ||
        metricsLimitKb < 100 ||
        metricsLimitKb > 1024
    ) {
        throw new Error(
            'UNLEASH_EXPERIMENTAL_CLIENT_METRICS_REQUEST_BODY_LIMIT_KB must be a whole number of KiB between 100 and 1024 (inclusive)',
        );
    }

    const app = express();
    const baseUriPath = config.server.baseUriPath || '';
    const publicFolder = config.publicFolder || findPublicFolder();
    const indexHTML = await loadIndexHTML(config, publicFolder);
    const logger = config.getLogger('lib/app.ts');

    try {
        app.set('trust proxy', config.server.trustProxy);
    } catch (error) {
        throw new Error(
            'TRUST_PROXY must be true, false, a whole number of proxies, or a comma-separated list of IP addresses and subnets',
            { cause: error },
        );
    }
    app.disable('x-powered-by');
    app.set('port', config.server.port);
    app.locals.baseUriPath = baseUriPath;
    if (config.server.serverMetrics && config.eventBus) {
        app.use(
            responseTimeMetrics(
                config.eventBus,
                config.flagResolver,
                services.instanceStatsService,
            ),
        );
    }

    app.use(requestLogger(config));

    app.use(`${baseUriPath}/api`, bearerTokenMiddleware(config)); // We only need bearer token compatibility on /api paths.

    if (typeof config.preHook === 'function') {
        config.preHook(app, config, services, db);
    }

    if (!config.server.disableCompression) {
        app.use(compression());
    }

    app.use(cookieParser());

    app.use((req, _res, next) => {
        req.url = normalizeUrlPath(req.url);
        next();
    });
    app.use(
        baseUriPath,
        createRateLimitMiddleware(config, 'beforeAuthentication'),
    );

    app.use(
        `${baseUriPath}/api/admin/features-batch`,
        express.json({ strict: false, limit: '500kB' }),
    );
    // Match only this POST route. The general parser skips an already parsed body.
    app.post(
        `${baseUriPath}/api/client/metrics`,
        express.json({
            strict: false,
            limit: metricsLimitKb * 1024,
        }),
    );
    app.use(
        unless(
            `${baseUriPath}/api/admin/features-batch`,
            express.json({ strict: false }),
        ),
    );

    app.use(secureHeaders(config));

    if (unleashSession) {
        app.use(unleashSession);

        app.use(`${baseUriPath}/api`, sessionTimeoutMiddleware(config));
    }

    app.use(express.urlencoded({ extended: true }));
    app.use(favicon(path.join(publicFolder, 'favicon.ico')));
    app.use(baseUriPath, favicon(path.join(publicFolder, 'favicon.ico')));
    // The operator supplies the font files, and may replace them, so they are
    // served with express.static defaults (no immutable, no long max-age).
    const selfHostedFontsPath = config.server.selfHostedFontsPath;
    if (selfHostedFontsPath) {
        app.use(
            `${baseUriPath}/fonts`,
            express.static(selfHostedFontsPath, { index: false }),
        );
    }
    app.use(baseUriPath, express.static(publicFolder, { index: false }));

    if (config.enableOAS && services.openApiService) {
        services.openApiService.useDocs(app);
    }
    app.use(
        `${baseUriPath}/api/frontend*`,
        corsOriginMiddleware(services, config),
    );
    app.options(
        `${baseUriPath}/api/streaming*`,
        corsOriginMiddleware(services, config),
    );

    app.use(
        `${baseUriPath}/api/client/features*`,
        userTokenClientApiLogger(config),
    );

    if (config.authentication.type === IAuthType.NONE) {
        logger.warn(
            'The AuthType=none option for Unleash is no longer recommended and will be removed in version 6.',
        );
        noApiToken(baseUriPath, app);
    }

    app.use(
        `${baseUriPath}/api/frontend`,
        frontendApiAccessMiddleware(config, services),
    );
    app.use(
        `${baseUriPath}/api/client`,
        backendApiAccessMiddleware(config, services),
    );
    app.use(baseUriPath, patMiddleware(config, services));
    app.use(baseUriPath, apiAccessMiddleware(config, services));

    switch (config.authentication.type) {
        case IAuthType.OPEN_SOURCE: {
            ossAuthentication(app, config.getLogger, config.server.baseUriPath);
            break;
        }
        case IAuthType.ENTERPRISE:
        case IAuthType.CUSTOM:
        case IAuthType.HOSTED: {
            if (config.authentication.customAuthHandler) {
                config.authentication.customAuthHandler(app, config, services);
            }
            break;
        }
        case IAuthType.NONE: {
            noAuthentication(baseUriPath, app);
            break;
        }
        default: {
            demoAuthentication(
                app,
                config.server.baseUriPath,
                services,
                config,
            );
            break;
        }
    }

    app.use(
        baseUriPath,
        createRateLimitMiddleware(config, 'afterAuthentication'),
    );

    app.use(
        baseUriPath,
        rbacMiddleware(config, stores, services.accessService),
    );

    app.use(`${baseUriPath}/api/admin`, sessionContextMiddleware());

    app.use(`${baseUriPath}/api/admin`, originMiddleware(config));

    app.use(`${baseUriPath}/api/admin`, auditAccessMiddleware(config));
    app.use(
        `${baseUriPath}/api/admin`,
        maintenanceMiddleware(config, services.maintenanceService),
    );

    if (typeof config.preRouterHook === 'function') {
        config.preRouterHook(app, config, services, stores, db);
    }

    // Setup API routes
    app.use(
        `${baseUriPath}/`,
        new IndexRouter(config, services, stores, db!).router,
    );

    if (process.env.NODE_ENV !== 'production') {
        app.use(errorHandler());
    } else {
        app.use(catchAllErrorHandler(config.getLogger));
    }

    app.get(`${baseUriPath}`, (_req, res) => {
        res.set('Content-Type', 'text/html');
        res.send(indexHTML);
    });

    // handle all API 404s
    app.use(`${baseUriPath}/api`, (req, res) => {
        const error = new NotFoundError(
            `The path you were looking for (${baseUriPath}/api${req.path}) is not available.`,
        );
        res.status(error.statusCode).send(error);
        return;
    });

    app.get(`${baseUriPath}/*`, (req, res) => {
        res.set('Content-Type', 'text/html');
        const requestPath = path.parse(req.url);
        // appropriately return 404 requests for assets with an extension (js, css, etc)
        if (requestPath.ext !== '' && requestPath.ext !== 'html') {
            res.set('Cache-Control', 'no-cache');
            res.status(404).send(indexHTML);
            return;
        }
        res.send(indexHTML);
    });

    return app;
}
