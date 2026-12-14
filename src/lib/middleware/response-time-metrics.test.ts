import {
    responseTimeMetrics,
    storeRequestedRoute,
} from './response-time-metrics.js';
import { REQUEST_TIME } from '../metric-events.js';
import { vi } from 'vitest';
import type { IFlagResolver } from '../server-impl.js';
import EventEmitter from 'events';
import type { RequestHandler } from 'express';
import NoAuthUser from '../types/no-auth-user.js';

const isDefined = async (timeInfo: any, limit = 10) => {
    let counter = 0;
    while (timeInfo === undefined) {
        // Waiting for event to be triggered
        await new Promise((resolve) => setTimeout(resolve, 10));
        counter++;
        if (counter > limit) {
            throw new Error('Event was not triggered');
        }
    }
};

const flagResolver = {
    ready: Promise.resolve(),
    isEnabled: vi.fn(),
    getAll: vi.fn(),
    getVariant: vi.fn(),
    getStaticContext: vi.fn(),
} as IFlagResolver;

// Make sure it's always cleaned up
let res: any;
beforeEach(() => {
    res = {
        statusCode: 200,
        locals: {}, // res will always have locals (according to express RequestHandler type)
        once: vi.fn((event: string, callback: () => void) => {
            if (event === 'finish') {
                callback();
            }
        }),
    };
});

describe('responseTimeMetrics new behavior', () => {
    const instanceStatsService = {
        getAppCountSnapshot: vi.fn() as () => number | undefined,
    };
    const eventBus = new EventEmitter();
    afterEach(() => {
        // (node:16735) MaxListenersExceededWarning: Possible EventEmitter memory leak detected. 11 request_time listeners added to [EventEmitter]. MaxListeners is 10. Use emitter.setMaxListeners() to increase limit
        eventBus.removeAllListeners();
    });

    test('uses baseUrl and route path to report metrics with flag enabled, but no res.locals.route', async () => {
        let timeInfo: any;
        // register a listener
        eventBus.on(REQUEST_TIME, (data) => {
            timeInfo = data;
        });
        const middleware = responseTimeMetrics(
            eventBus,
            flagResolver,
            instanceStatsService,
        );
        const req = {
            baseUrl: '/api/admin',
            route: {
                path: '/features',
            },
            method: 'GET',
            path: 'should-not-be-used',
            headers: {},
        };

        // @ts-expect-error req doesn't have all properties and we're not passing next
        middleware(req, res, () => {});

        await isDefined(timeInfo);
        expect(timeInfo).toMatchObject({
            path: '/api/admin/features',
            method: 'GET',
            statusCode: 200,
            time: expect.any(Number),
        });
        expect(timeInfo.time).toBeGreaterThan(0);
        expect(res.once).toHaveBeenCalledWith('finish', expect.any(Function));
    });

    test('uses res.locals.route to report metrics when flag enabled', async () => {
        let timeInfo: any;
        // register a listener
        eventBus.on(REQUEST_TIME, (data) => {
            timeInfo = data;
        });
        const middleware = responseTimeMetrics(
            eventBus,
            flagResolver,
            instanceStatsService,
        );
        const req = {
            baseUrl: '/api/admin',
            route: {
                path: '/features',
            },
            method: 'GET',
            path: 'should-not-be-used',
        };
        const reqWithoutRoute = {
            method: 'GET',
            headers: {},
        };

        // @ts-expect-error req and res doesn't have all properties
        storeRequestedRoute(req, res, () => {});
        // @ts-expect-error req and res doesn't have all properties
        middleware(reqWithoutRoute, res, () => {});

        await isDefined(timeInfo);
        expect(timeInfo).toMatchObject({
            path: '/api/admin/features',
            method: 'GET',
            statusCode: 200,
            time: expect.any(Number),
        });
        expect(timeInfo.time).toBeGreaterThan(0);
        expect(res.once).toHaveBeenCalledWith('finish', expect.any(Function));
    });

    test.each([
        undefined,
        '/',
    ])('reports (hidden) when route is undefined and path is %s', async (path: string) => {
        let timeInfo: any;
        // register a listener
        eventBus.on(REQUEST_TIME, (data) => {
            timeInfo = data;
        });
        const middleware = responseTimeMetrics(
            eventBus,
            flagResolver,
            instanceStatsService,
        );
        const req = {
            baseUrl: '/api/admin',
            method: 'GET',
            path: 'should-not-be-used',
        };
        const reqWithoutRoute = {
            method: 'GET',
            path,
            headers: {},
        };

        // @ts-expect-error req and res doesn't have all properties
        storeRequestedRoute(req, res, () => {});
        // @ts-expect-error req and res doesn't have all properties
        middleware(reqWithoutRoute, res, () => {});

        await isDefined(timeInfo);
        expect(timeInfo).toMatchObject({
            path: '(hidden)',
            method: 'GET',
            statusCode: 200,
            time: expect.any(Number),
        });
        expect(timeInfo.time).toBeGreaterThan(0);
        expect(res.once).toHaveBeenCalledWith('finish', expect.any(Function));
    });

    test.each([
        ['/api/admin/features', '/api/admin/(hidden)'],
        ['/api/admin/features/my-feature', '/api/admin/(hidden)'],
        ['/api/frontend/client/metrics', '/api/frontend/(hidden)'],
        ['/api/client/metrics', '/api/client/(hidden)'],
        ['/edge/validate', '/edge/(hidden)'],
        ['/whatever', '(hidden)'],
        ['/healthz', '(hidden)'],
        ['/internal-backstage/prometheus', '(hidden)'],
    ])('when path is %s and route is undefined, reports %s', async (path: string, expected: string) => {
        let timeInfo: any;
        // register a listener
        eventBus.on(REQUEST_TIME, (data) => {
            timeInfo = data;
        });
        const middleware = responseTimeMetrics(
            eventBus,
            flagResolver,
            instanceStatsService,
        );
        const req = {
            baseUrl: '/api/admin',
            method: 'GET',
            path: 'should-not-be-used',
        };
        const reqWithoutRoute = {
            method: 'GET',
            path,
            headers: {},
        };

        // @ts-expect-error req and res doesn't have all properties
        storeRequestedRoute(req, res, () => {});
        // @ts-expect-error req and res doesn't have all properties
        middleware(reqWithoutRoute, res, () => {});

        await isDefined(timeInfo);
        expect(timeInfo).toMatchObject({
            path: expected,
            time: expect.any(Number),
            method: 'GET',
            statusCode: 200,
        });
        expect(timeInfo.time).toBeGreaterThan(0);
    });
});

describe('responseTimeMetrics app name', () => {
    const eventBus = new EventEmitter();
    const instanceStatsService = { getAppCountSnapshot: () => 0 };
    const apiTokenUser = { isAPI: true, type: 'backend' };
    const apiTokenRequest = (appName: string) => ({
        user: apiTokenUser,
        headers: { 'x-unleash-appname': appName },
    });

    afterEach(() => {
        eventBus.removeAllListeners();
    });

    const reportedAppName = (
        middleware: RequestHandler,
        req: { user?: object; headers: Record<string, string> },
    ): string | undefined => {
        let appName: string | undefined;
        eventBus.once(REQUEST_TIME, (data) => {
            appName = data.appName;
        });
        middleware(
            // @ts-expect-error req doesn't have all properties
            { method: 'GET', path: '/api/client/features', query: {}, ...req },
            res,
            () => {},
        );
        return appName;
    };

    const reportAppNames = (middleware: RequestHandler, appNames: string[]) => {
        for (const appName of appNames) {
            reportedAppName(middleware, apiTokenRequest(appName));
        }
    };

    test('reports the app name of requests made with an API token', () => {
        const middleware = responseTimeMetrics(
            eventBus,
            flagResolver,
            instanceStatsService,
        );

        const appName = reportedAppName(middleware, apiTokenRequest('my-app'));

        expect(appName).toBe('my-app');
    });

    test('reports the app name of requests made with a personal access token', () => {
        const middleware = responseTimeMetrics(
            eventBus,
            flagResolver,
            instanceStatsService,
        );

        const appName = reportedAppName(middleware, {
            user: { isAPI: false, accountToken: { id: 1, type: 'mcp' } },
            headers: { 'x-unleash-appname': 'my-app' },
        });

        expect(appName).toBe('my-app');
    });

    test('does not report an app name for requests that are not signed in', () => {
        const middleware = responseTimeMetrics(
            eventBus,
            flagResolver,
            instanceStatsService,
        );

        const appName = reportedAppName(middleware, {
            headers: { 'x-unleash-appname': 'my-app' },
        });

        expect(appName).toBeUndefined();
    });

    test('does not report an app name for session requests, even with an authorization header', () => {
        const middleware = responseTimeMetrics(
            eventBus,
            flagResolver,
            instanceStatsService,
        );

        const appName = reportedAppName(middleware, {
            user: { isAPI: false, accountToken: undefined },
            headers: { authorization: 'token', 'x-unleash-appname': 'my-app' },
        });

        expect(appName).toBeUndefined();
    });

    test('does not report an app name when authentication is turned off', () => {
        const middleware = responseTimeMetrics(
            eventBus,
            flagResolver,
            instanceStatsService,
        );

        const appName = reportedAppName(middleware, {
            user: new NoAuthUser(),
            headers: { 'x-unleash-appname': 'my-app' },
        });

        expect(appName).toBeUndefined();
    });

    test('shortens a long app name to 255 characters', () => {
        const middleware = responseTimeMetrics(
            eventBus,
            flagResolver,
            instanceStatsService,
        );

        const appName = reportedAppName(
            middleware,
            apiTokenRequest('a'.repeat(300)),
        );

        expect(appName).toBe('a'.repeat(255));
    });

    test('stops reporting new app names after 1000 distinct ones', () => {
        const middleware = responseTimeMetrics(
            eventBus,
            flagResolver,
            instanceStatsService,
        );
        reportAppNames(
            middleware,
            Array.from({ length: 1000 }, (_, index) => `app-${index}`),
        );

        const newAppName = reportedAppName(
            middleware,
            apiTokenRequest('app-1000'),
        );
        const knownAppName = reportedAppName(
            middleware,
            apiTokenRequest('app-0'),
        );

        expect(newAppName).toBeUndefined();
        expect(knownAppName).toBe('app-0');
    });
});
