import { performance } from 'node:perf_hooks';
import { REQUEST_TIME, SDK_CONNECTION_ID_RECEIVED } from '../metric-events.js';
import type EventEmitter from 'events';
import type { RequestHandler } from 'express';
import type { IFlagResolver } from '../internals.js';
import type { InstanceStatsService } from '../server-impl.js';
import type { IAuthRequest } from '../routes/unleash-types.js';

const appNameReportingThreshold = 1000;
const maxAppNameLength = 255;

export const storeRequestedRoute: RequestHandler = (req, res, next) => {
    if (req.route) {
        res.locals = {
            ...res.locals,
            route: `${req.baseUrl}${req.route.path}`,
        };
    }
    next();
};

function collapse(path: string): string {
    let prefix = '';
    if (path) {
        if (path.startsWith('/api/admin')) {
            prefix = '/api/admin/';
        } else if (path.startsWith('/api/client')) {
            prefix = '/api/client/';
        } else if (path.startsWith('/api/frontend')) {
            prefix = '/api/frontend/';
        } else if (path.startsWith('/api')) {
            prefix = '/api/';
        } else if (path.startsWith('/edge')) {
            prefix = '/edge/';
        } else if (path.startsWith('/auth')) {
            prefix = '/auth/';
        }
    }

    return `${prefix}(hidden)`;
}

export function responseTimeMetrics(
    eventBus: EventEmitter,
    flagResolver: IFlagResolver,
    instanceStatsService: Pick<InstanceStatsService, 'getAppCountSnapshot'>,
): RequestHandler {
    const reportedAppNames = new Set<string>();
    const tryAddAppName = (appName: string): boolean => {
        if (reportedAppNames.has(appName)) {
            return true;
        }
        if (reportedAppNames.size >= appNameReportingThreshold) {
            return false;
        }
        reportedAppNames.add(appName);
        return true;
    };

    return (req, res, next) => {
        const start = performance.now();

        res.once('finish', () => {
            const {
                method,
                path: reqPath,
                originalUrl,
                headers,
                query,
                user,
            } = req as IAuthRequest;
            const statusCode = res.statusCode;

            // — derive pathname —
            let pathname: string | undefined;
            if (res.locals.route) {
                pathname = res.locals.route;
            } else if (req.route) {
                pathname = req.baseUrl + req.route.path;
            }
            pathname = pathname ?? collapse(reqPath);

            // — derive appName (feature‐flagged, capped) —
            // Only requests authenticated with a token (API token, PAT or service account token). A session can
            // send any Authorization header, and the UI's ?appName=IS:<name> token-list filter is not an app name.
            let appName: string | undefined;
            if (
                ((user?.isAPI && 'type' in user) ||
                    (user &&
                        'accountToken' in user &&
                        user.accountToken !== undefined)) &&
                !flagResolver.isEnabled('responseTimeWithAppNameKillSwitch') &&
                (instanceStatsService.getAppCountSnapshot('7d') ??
                    appNameReportingThreshold) < appNameReportingThreshold
            ) {
                const reportedAppName =
                    headers['x-unleash-appname'] ??
                    headers['unleash-appname'] ??
                    query.appName;
                if (typeof reportedAppName === 'string') {
                    const shortenedAppName = reportedAppName.slice(
                        0,
                        maxAppNameLength,
                    );
                    if (tryAddAppName(shortenedAppName)) {
                        appName = shortenedAppName;
                    }
                }
            }

            // — optional SDK connection tracking —
            if (flagResolver.isEnabled('uniqueSdkTracking')) {
                const connId =
                    headers['unleash-connection-id'] ||
                    headers['x-unleash-connection-id'] ||
                    headers['unleash-instanceid'];

                if (originalUrl.includes('/api/client') && connId) {
                    eventBus.emit(SDK_CONNECTION_ID_RECEIVED, {
                        connectionId: connId,
                        type: 'backend',
                    });
                }
                if (originalUrl.includes('/api/frontend') && connId) {
                    eventBus.emit(SDK_CONNECTION_ID_RECEIVED, {
                        connectionId: connId,
                        type: 'frontend',
                    });
                }
            }

            // include in the calculation the time of all the methods above
            const delta = performance.now() - start;
            eventBus.emit(REQUEST_TIME, {
                path: pathname,
                method,
                statusCode,
                time: +delta.toFixed(6),
                appName,
            });
        });

        next();
    };
}
