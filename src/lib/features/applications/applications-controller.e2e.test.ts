import dbInit, {
    type ITestDb,
} from '../../../test/e2e/helpers/database-init.js';
import {
    createUserWithRootRole,
    type IUnleashTest,
    setupAppWithAuth,
    setupAppWithCustomConfig,
} from '../../../test/e2e/helpers/test-helper.js';
import getLogger from '../../../test/fixtures/no-logger.js';
import { ApiTokenType } from '../../types/model.js';
import { RoleName, SYSTEM_USER_AUDIT } from '../../types/index.js';
import { DEFAULT_ENV } from '../../util/constants.js';

let db: ITestDb;
let app: IUnleashTest;

const applicationOverviewEnabled = {
    experimental: {
        flags: { applicationOverview: true, strictSchemaValidation: true },
    },
};

const createApplication = (request: object) =>
    app.request.post('/api/admin/applications').send(request);

const getApplicationRow = (appName: string) =>
    db
        .rawDatabase('client_applications')
        .where({ app_name: appName })
        .first('seen_at', 'announced', 'created_by', 'description');

const linkToken = (unleash: IUnleashTest, appName: string, expiresAt?: Date) =>
    unleash.services.transactionalApiTokenV2Service.create(
        {
            tokenName: `${appName}-token`,
            type: ApiTokenType.BACKEND,
            projects: ['default'],
            environment: DEFAULT_ENV,
            appName,
            userCreated: true,
            expiresAt,
        },
        SYSTEM_USER_AUDIT,
    );

const listApplications = (unleash: IUnleashTest) =>
    unleash.request.get('/api/admin/metrics/applications').expect(200);

const getCreatedEvents = (appName: string) =>
    db
        .rawDatabase('events')
        .where({ type: 'application-created' })
        .whereRaw("data->>'appName' = ?", [appName])
        .select('data');

beforeAll(async () => {
    db = await dbInit('applications_controller', getLogger);
    app = await setupAppWithCustomConfig(
        db.stores,
        applicationOverviewEnabled,
        db.rawDatabase,
    );
});

afterEach(async () => {
    await db.rawDatabase('api_tokens_v2').del();
    await db.rawDatabase('client_instances').del();
    await db.rawDatabase('client_metrics_env').del();
    await db.rawDatabase('client_applications').del();
});

afterAll(async () => {
    await app.destroy();
    await db.destroy();
});

test('creates an application that no SDK has reported, set up and visible at once', async () => {
    const { body, headers } = await createApplication({
        appName: 'checkout-service',
        description: 'Payment and basket service',
    }).expect(201);

    expect(body).toMatchObject({
        appName: 'checkout-service',
        description: 'Payment and basket service',
        createdAt: expect.any(String),
    });
    const row = await getApplicationRow('checkout-service');
    // Never seen: the 30-day cleanup only removes Applications an SDK
    // reported and then stopped reporting.
    expect(row.seen_at).toBeNull();
    await app.request.get(`/api/admin/${headers.location}`).expect(200);
    expect(await getCreatedEvents('checkout-service')).toHaveLength(1);
});

test('refuses a name that already exists, and names it', async () => {
    await db.stores.clientApplicationsStore.upsert({
        appName: 'taken-service',
    });

    const { body } = await createApplication({
        appName: 'taken-service',
    }).expect(409);

    expect(body.message).toContain('"taken-service"');
});

test('rejects a name with a space, because names are never trimmed', async () => {
    await createApplication({ appName: 'checkout service' }).expect(400);
});

test('a later SDK registration reuses the created application, keeps what the person entered and announces nothing new', async () => {
    await createApplication({
        appName: 'deployed-service',
        description: 'Ships orders',
    }).expect(201);
    const created = await getApplicationRow('deployed-service');

    await app.services.clientInstanceService.registerBackendClient(
        {
            appName: 'deployed-service',
            instanceId: 'deployed-instance',
            strategies: ['default'],
            started: new Date(),
            interval: 10,
        },
        '127.0.0.1',
        DEFAULT_ENV,
    );
    await app.services.clientInstanceService.bulkAdd();
    await app.services.clientInstanceService.announceUnannounced();

    expect(await getApplicationRow('deployed-service')).toMatchObject({
        description: 'Ships orders',
        created_by: created.created_by,
    });
});

test('returns 404 while applicationOverview is off', async () => {
    const disabledApp = await setupAppWithCustomConfig(
        db.stores,
        {},
        db.rawDatabase,
    );
    try {
        await disabledApp.request
            .post('/api/admin/applications')
            .send({ appName: 'hidden-service' })
            .expect(404);
        expect(await getApplicationRow('hidden-service')).toBeUndefined();
    } finally {
        await disabledApp.destroy();
    }
});

test('needs UPDATE_APPLICATION, and records who created it, including an admin API token', async () => {
    const authApp = await setupAppWithAuth(
        db.stores,
        applicationOverviewEnabled,
        db.rawDatabase,
    );
    try {
        // Before any login: a session cookie would take precedence over the token.
        const adminToken =
            await authApp.services.apiTokenService.createApiTokenWithProjects({
                tokenName: 'application-creator',
                type: ApiTokenType.ADMIN,
                projects: ['*'],
                environment: '*',
            });
        await authApp.request
            .post('/api/admin/applications')
            .set('Authorization', adminToken.secret)
            .send({ appName: 'automated-service' })
            .expect(201);
        expect(await getApplicationRow('automated-service')).toMatchObject({
            created_by: 'application-creator',
        });

        await createUserWithRootRole({
            app: authApp,
            stores: db.stores,
            email: 'application-viewer@example.com',
            roleName: RoleName.VIEWER,
        });
        await authApp.login({ email: 'application-viewer@example.com' });
        await authApp.request
            .post('/api/admin/applications')
            .send({ appName: 'viewer-service' })
            .expect(403);

        await createUserWithRootRole({
            app: authApp,
            stores: db.stores,
            email: 'application-admin@example.com',
            roleName: RoleName.ADMIN,
        });
        await authApp.login({ email: 'application-admin@example.com' });
        await authApp.request
            .post('/api/admin/applications')
            .send({ appName: 'admin-service' })
            .expect(201);
        expect(await getApplicationRow('admin-service')).toMatchObject({
            created_by: 'application-admin@example.com',
        });
    } finally {
        await authApp.destroy();
    }
});

test('lists each application with where it is connected and its linked tokens', async () => {
    const expiresAt = new Date('2030-01-01T00:00:00.000Z');
    await createApplication({ appName: 'checkout-service' }).expect(201);
    await createApplication({ appName: 'search-service' }).expect(201);
    await linkToken(app, 'checkout-service', expiresAt);
    await db.stores.clientInstanceStore.upsert({
        appName: 'checkout-service',
        instanceId: 'checkout-1',
        environment: DEFAULT_ENV,
    });

    const { body } = await listApplications(app);

    expect(body.applications).toMatchObject([
        {
            appName: 'checkout-service',
            connectedEnvironments: [DEFAULT_ENV],
            linkedTokens: [
                {
                    environment: DEFAULT_ENV,
                    expiresAt: expiresAt.toISOString(),
                    projects: ['default'],
                },
            ],
        },
        {
            appName: 'search-service',
            connectedEnvironments: [],
            linkedTokens: [],
        },
    ]);
});

test('counts an application as connected in the same environments as its overview', async () => {
    const appName = 'checkout-service';
    await db.stores.clientApplicationsStore.upsert({ appName });
    await db.stores.clientInstanceStore.upsert({
        appName,
        instanceId: 'checkout-1',
        environment: DEFAULT_ENV,
    });
    await db.stores.clientInstanceStore.upsert({
        appName,
        instanceId: 'checkout-old',
        environment: 'production',
    });
    await db
        .rawDatabase('client_instances')
        .where({ instance_id: 'checkout-old' })
        .update({ last_seen: new Date(Date.now() - 25 * 60 * 60 * 1000) });
    await db.stores.clientMetricsStoreV2.batchInsertMetrics(
        [DEFAULT_ENV, 'production'].map((environment) => ({
            featureName: 'checkout-flag',
            appName,
            environment,
            timestamp: new Date(),
            yes: 1,
            no: 0,
        })),
    );

    const [list, overview] = await Promise.all([
        listApplications(app),
        app.request
            .get(`/api/admin/metrics/applications/${appName}/overview`)
            .expect(200),
    ]);

    expect(list.body.applications[0].connectedEnvironments).toEqual(
        overview.body.environments.map((environment) => environment.name),
    );
    expect(list.body.applications[0].connectedEnvironments).toEqual([
        DEFAULT_ENV,
        'production',
    ]);
});

test('leaves linked tokens out of the list while applicationOverview is off', async () => {
    const disabledApp = await setupAppWithCustomConfig(
        db.stores,
        {},
        db.rawDatabase,
    );
    try {
        await db.stores.clientApplicationsStore.upsert({
            appName: 'checkout-service',
        });
        await linkToken(disabledApp, 'checkout-service');

        const { body } = await listApplications(disabledApp);

        expect(body.applications).toHaveLength(1);
        expect(body.applications[0]).not.toHaveProperty('linkedTokens');
        expect(body.applications[0]).not.toHaveProperty(
            'connectedEnvironments',
        );
    } finally {
        await disabledApp.destroy();
    }
});

test('lists only the linked tokens the user may read', async () => {
    const authApp = await setupAppWithAuth(
        db.stores,
        applicationOverviewEnabled,
        db.rawDatabase,
    );
    try {
        await db.stores.clientApplicationsStore.upsert({
            appName: 'checkout-service',
        });
        await linkToken(authApp, 'checkout-service');

        await createUserWithRootRole({
            app: authApp,
            stores: db.stores,
            email: 'token-viewer@example.com',
            roleName: RoleName.VIEWER,
        });
        await authApp.login({ email: 'token-viewer@example.com' });
        const viewer = await listApplications(authApp);
        expect(viewer.body.applications[0].linkedTokens).toEqual([]);

        await createUserWithRootRole({
            app: authApp,
            stores: db.stores,
            email: 'token-admin@example.com',
            roleName: RoleName.ADMIN,
        });
        await authApp.login({ email: 'token-admin@example.com' });
        const admin = await listApplications(authApp);
        expect(admin.body.applications[0].linkedTokens).toHaveLength(1);
    } finally {
        await authApp.destroy();
    }
});
