import dbInit, { type ITestDb } from '../../helpers/database-init.js';
import {
    type IUnleashTest,
    setupAppWithCustomConfig,
} from '../../helpers/test-helper.js';
import getLogger from '../../../fixtures/no-logger.js';
import { ApiTokenType, type IApiToken } from '../../../../lib/types/model.js';
import { DEFAULT_ENV } from '../../../../lib/server-impl.js';
import { SYSTEM_USER_AUDIT } from '../../../../lib/types/core.js';

let app: IUnleashTest;
let db: ITestDb;
let defaultToken: IApiToken;
let frontendToken: IApiToken;

const metrics = {
    appName: 'appName',
    instanceId: 'instanceId',
    bucket: {
        start: '2016-11-03T07:16:43.572Z',
        stop: '2016-11-03T07:16:53.572Z',
        toggles: {
            'toggle-name-1': {
                yes: 123,
                no: 321,
                variants: {
                    'variant-1': 123,
                    'variant-2': 321,
                },
            },
            'toggle-name-2': {
                yes: 123,
                no: 321,
                variants: {
                    'variant-1': 123,
                    'variant-2': 321,
                },
            },
            'toggle-name-3': {
                yes: 123,
                no: 321,
                variants: {
                    'variant-1': 123,
                    'variant-2': 321,
                },
            },
        },
    },
};

beforeAll(async () => {
    db = await dbInit('applications_serial', getLogger, {});
    app = await setupAppWithCustomConfig(
        db.stores,
        {
            experimental: {
                flags: {
                    strictSchemaValidation: true,
                    allowDeprecatedApiTokenMiddleware: true,
                },
            },
        },
        db.rawDatabase,
    );

    defaultToken =
        await app.services.apiTokenService.createApiTokenWithProjects({
            type: ApiTokenType.BACKEND,
            projects: ['default'],
            environment: DEFAULT_ENV,
            tokenName: 'tester',
        });

    frontendToken =
        await app.services.apiTokenService.createApiTokenWithProjects({
            type: ApiTokenType.FRONTEND,
            projects: ['default'],
            environment: DEFAULT_ENV,
            tokenName: 'tester',
        });
});

beforeEach(async () => {
    await Promise.all([
        db.stores.clientMetricsStoreV2.deleteAll(),
        db.stores.clientInstanceStore.deleteAll(),
        db.stores.featureToggleStore.deleteAll(),
        db.stores.clientApplicationsStore.deleteAll(),
    ]);
    app.services.clientInstanceService.seenClients = {};
});

afterAll(async () => {
    await app.destroy();
    await db.destroy();
});

test('should show correct application metrics', async () => {
    await Promise.all([
        app.createFeature('toggle-name-1'),
        app.createFeature('toggle-name-2'),
        app.createFeature('toggle-name-3'),
        app.request.post('/api/client/register').send({
            appName: metrics.appName,
            instanceId: metrics.instanceId,
            strategies: ['default'],
            sdkVersion: 'unleash-client-node:3.2.1',
            started: Date.now(),
            interval: 10,
        }),
        app.request.post('/api/client/register').send({
            appName: metrics.appName,
            instanceId: 'another-instance',
            strategies: ['default'],
            sdkVersion: 'unleash-client-node:3.2.2',
            started: Date.now(),
            interval: 10,
        }),
    ]);
    await app.services.clientInstanceService.bulkAdd();
    await app.request
        .post('/api/client/metrics')
        .set('Authorization', defaultToken.secret)
        .send(metrics)
        .expect(202);

    await app.services.clientMetricsServiceV2.bulkAdd();

    const { body } = await app.request
        .get(`/api/admin/metrics/applications/${metrics.appName}/overview`)
        .expect(200);

    const expected = {
        projects: ['default'],
        issues: {
            missingStrategies: [],
        },
        environments: [
            {
                instanceCount: 2,
                name: DEFAULT_ENV,
                frontendSdks: [],
                backendSdks: [
                    'unleash-client-node:3.2.1',
                    'unleash-client-node:3.2.2',
                ],
                sdks: [
                    'unleash-client-node:3.2.1',
                    'unleash-client-node:3.2.2',
                ],
            },
        ],
        featureCount: 3,
    };

    expect(body).toMatchObject(expected);

    const { body: instancesBody } = await app.request
        .get(
            `/api/admin/metrics/instances/${metrics.appName}/environment/${DEFAULT_ENV}`,
        )
        .expect(200);

    expect(
        instancesBody.instances.sort((a, b) =>
            a.instanceId.localeCompare(b.instanceId),
        ),
    ).toMatchObject([
        {
            instanceId: 'another-instance',
            sdkVersion: 'unleash-client-node:3.2.2',
        },
        { instanceId: 'instanceId', sdkVersion: 'unleash-client-node:3.2.1' },
    ]);

    const { body: outdatedSdks } = await app.request
        .get(`/api/admin/projects/default/sdks/outdated`)
        .expect(200);

    expect(outdatedSdks).toMatchObject({
        sdks: [
            {
                sdkVersion: 'unleash-client-node:3.2.1',
                applications: ['appName'],
            },
            {
                sdkVersion: 'unleash-client-node:3.2.2',
                applications: ['appName'],
            },
        ],
    });
});

test('should report frontend application instances', async () => {
    await app.request
        .post('/api/frontend/client/metrics')
        .set('Authorization', frontendToken.secret)
        .set('Unleash-Sdk', 'unleash-client-js:1.0.0')
        .send(metrics)
        .expect(200);
    await app.services.clientInstanceService.bulkAdd();

    const { body } = await app.request
        .get(
            `/api/admin/metrics/instances/${metrics.appName}/environment/${DEFAULT_ENV}`,
        )
        .expect(200);

    expect(body).toMatchObject({
        instances: [
            {
                instanceId: metrics.instanceId,
                clientIp: null,
                sdkVersion: 'unleash-client-js:1.0.0',
            },
        ],
    });
});

test('should show missing features and strategies', async () => {
    await Promise.all([
        app.createFeature('toggle-name-1'),
        app.request.post('/api/client/register').send({
            appName: metrics.appName,
            instanceId: metrics.instanceId,
            strategies: ['my-special-strategy'],
            sdkVersion: 'unleash-client-node:1.0.0',
            started: Date.now(),
            interval: 10,
        }),
    ]);
    await app.services.clientInstanceService.bulkAdd();
    await app.request
        .post('/api/client/metrics')
        .set('Authorization', defaultToken.secret)
        .send(metrics)
        .expect(202);

    await app.services.clientMetricsServiceV2.bulkAdd();

    const { body } = await app.request
        .get(`/api/admin/metrics/applications/${metrics.appName}/overview`)
        .expect(200);

    const expected = {
        projects: ['default'],
        environments: [
            {
                instanceCount: 1,
                name: DEFAULT_ENV,
                sdks: ['unleash-client-node:1.0.0'],
                issues: {
                    missingFeatures: ['toggle-name-2', 'toggle-name-3'],
                    outdatedSdks: ['unleash-client-node:1.0.0'],
                },
            },
        ],
        issues: {
            missingStrategies: ['my-special-strategy'],
        },
        featureCount: 3,
    };

    expect(body).toMatchObject(expected);
});

test('shows an environment where the application has instances but evaluated nothing', async () => {
    await db.stores.clientApplicationsStore.upsert({ appName: 'idle-app' });
    await db.stores.clientInstanceStore.upsert({
        appName: 'idle-app',
        instanceId: 'idle-1',
        environment: DEFAULT_ENV,
    });

    const { body } = await app.request
        .get('/api/admin/metrics/applications/idle-app/overview')
        .expect(200);

    expect(body).toMatchObject({
        featureCount: 0,
        environments: [
            {
                name: DEFAULT_ENV,
                instanceCount: 1,
                issues: { missingFeatures: [] },
            },
        ],
    });
});

test('should not return instances older than 24h', async () => {
    await app.request
        .post('/api/client/metrics')
        .set('Authorization', defaultToken.secret)
        .send(metrics)
        .expect(202);

    await app.services.clientMetricsServiceV2.bulkAdd();
    await app.services.clientInstanceService.bulkAdd();

    await db.stores.clientApplicationsStore.upsert({
        appName: metrics.appName,
    });
    await db.stores.clientInstanceStore.upsert({
        appName: metrics.appName,
        clientIp: '127.0.0.1',
        instanceId: 'old-instance',
        lastSeen: new Date(Date.now() - 26 * 60 * 60 * 1000), // 26 hours ago
    });

    const { body } = await app.request
        .get(`/api/admin/metrics/applications/${metrics.appName}/overview`)
        .expect(200);

    const expected = {
        environments: [
            {
                instanceCount: 1,
            },
        ],
    };

    expect(body).toMatchObject(expected);

    const { body: instancesBody } = await app.request
        .get(
            `/api/admin/metrics/instances/${metrics.appName}/environment/${DEFAULT_ENV}`,
        )
        .expect(200);

    expect(instancesBody.instances).toHaveLength(1);
    expect(instancesBody.instances).toMatchObject([
        {
            instanceId: metrics.instanceId,
        },
    ]);
});

test('refuses to delete an application that a token is linked to, and keeps its instances', async () => {
    const appName = 'linked-application';
    await db.stores.clientApplicationsStore.upsert({ appName });
    await db.stores.clientInstanceStore.upsert({
        appName,
        instanceId: 'linked-instance',
        environment: DEFAULT_ENV,
    });
    const token = await app.services.transactionalApiTokenV2Service.create(
        {
            tokenName: 'linked-token',
            type: ApiTokenType.BACKEND,
            projects: ['default'],
            environment: DEFAULT_ENV,
            appName,
            userCreated: true,
        },
        SYSTEM_USER_AUDIT,
    );

    // beforeEach empties client_applications, which fails while a token
    // still points at the application, so remove the token whatever happens.
    try {
        const { body } = await app.request
            .delete(`/api/admin/metrics/applications/${appName}`)
            .expect(400);
        expect(body.details[0].message).toBe(
            'Application cannot be deleted while it is in use',
        );
        expect(await db.stores.clientApplicationsStore.exists(appName)).toBe(
            true,
        );
        expect(
            await db.stores.clientInstanceStore.getByAppName(appName),
        ).toHaveLength(1);
    } finally {
        await db.stores.apiTokenV2Store.delete(token.selector);
    }
});

test('lists the flags an application evaluated in the last 24 hours', async () => {
    await app.createFeature('checkout');
    await app.createFeature('payments');
    const metric = {
        appName: 'web',
        featureName: 'checkout',
        environment: DEFAULT_ENV,
        timestamp: new Date(),
        yes: 3,
        no: 1,
    };
    await db.stores.clientMetricsStoreV2.batchInsertMetrics([
        metric,
        { ...metric, featureName: 'payments', yes: 50, no: 50 },
    ]);

    const { body } = await app.request
        .get('/api/admin/metrics/applications/web/flags')
        .query({ sortBy: 'total', sortOrder: 'desc', limit: 1 })
        .expect(200);

    expect(body).toMatchObject({
        flags: [{ name: 'payments', project: 'default', yes: 50, no: 50 }],
        total: 2,
        limit: 1,
        offset: 0,
    });
});

test('lists only the evaluated flags whose name matches the search', async () => {
    await app.createFeature('search-banner');
    await app.createFeature('search-footer');
    const metric = {
        appName: 'search-web',
        featureName: 'search-banner',
        environment: DEFAULT_ENV,
        timestamp: new Date(),
        yes: 1,
        no: 1,
    };
    await db.stores.clientMetricsStoreV2.batchInsertMetrics([
        metric,
        { ...metric, featureName: 'search-footer' },
    ]);

    const { body } = await app.request
        .get('/api/admin/metrics/applications/search-web/flags')
        .query({ query: 'banner' })
        .expect(200);

    expect(body).toMatchObject({
        flags: [{ name: 'search-banner' }],
        total: 1,
    });
});

test('lists no flags for an application that reported nothing', async () => {
    const { body } = await app.request
        .get('/api/admin/metrics/applications/unknown/flags')
        .expect(200);

    expect(body).toEqual({ flags: [], total: 0, limit: 25, offset: 0 });
});

test('lists applications whose names match built-in object property names', async () => {
    const appNames = ['constructor', 'toString', '__proto__', 'my-app'];
    for (const appName of appNames) {
        await app.request
            .post('/api/client/register')
            .set('Authorization', defaultToken.secret)
            .send({
                appName,
                instanceId: 'instance-1',
                strategies: ['default'],
                started: Date.now(),
                interval: 10,
            })
            .expect(202);
    }
    await app.services.clientInstanceService.bulkAdd();

    const { body } = await app.request
        .get('/api/admin/metrics/applications')
        .expect(200);

    const byName = (a: string, b: string) => a.localeCompare(b);
    expect(
        body.applications.sort((a, b) => byName(a.appName, b.appName)),
    ).toMatchObject(
        appNames.sort(byName).map((appName) => ({
            appName,
            usage: [{ project: 'default', environments: [DEFAULT_ENV] }],
        })),
    );
});
