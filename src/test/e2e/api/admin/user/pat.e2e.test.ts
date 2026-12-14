import {
    type IUnleashTest,
    setupAppWithAuth,
} from '../../../helpers/test-helper.js';
import dbInit, { type ITestDb } from '../../../helpers/database-init.js';
import getLogger from '../../../../fixtures/no-logger.js';
import type { IPatStore } from '../../../../../lib/features/pat/pat-store-type.js';
import { createPatService } from '../../../../../lib/features/pat/createPatService.js';
import { createTestConfig } from '../../../../config/test-config.js';
import { TEST_AUDIT_USER } from '../../../../../lib/types/index.js';
import { REQUEST_TIME } from '../../../../../lib/metric-events.js';

let app: IUnleashTest;
let db: ITestDb;
let patStore: IPatStore;

const tomorrow = new Date();
let firstSecret: string;
let firstId: string;
tomorrow.setDate(tomorrow.getDate() + 1);

beforeAll(async () => {
    getLogger.setMuteError(true);
    db = await dbInit('user_pat', getLogger);
    patStore = db.stores.patStore;
    app = await setupAppWithAuth(
        db.stores,
        {
            experimental: {
                flags: {
                    tokenExpiryNotifications: true,
                    accountTokenType: true,
                    restrictMcpToken: true,
                },
            },
        },
        db.rawDatabase,
    );

    await app.request
        .post(`/auth/demo/login`)
        .send({
            email: 'user@getunleash.io',
        })
        .expect(200);
});

afterAll(async () => {
    getLogger.setMuteError(false);
    await app.destroy();
    await db.destroy();
});

test('should create a PAT', async () => {
    const description = 'expected description';
    const { request } = app;

    const { body } = await request
        .post('/api/admin/user/tokens')
        .send({
            expiresAt: tomorrow,
            description: description,
        })
        .set('Content-Type', 'application/json')
        .expect(201);

    expect(new Date(body.expiresAt)).toEqual(tomorrow);
    expect(body.description).toEqual(description);
    firstSecret = body.secret;
    firstId = body.id;

    const events = await db.stores.eventStore.getEvents();
    const event = events.find(
        (event) => event.type === 'pat-created' && event.data.id === body.id,
    );
    expect(event?.data).toMatchObject({
        id: body.id,
        description,
        expiresAt: body.expiresAt,
        secure: true,
        selector: body.secret.slice('user:v2_'.length, 'user:v2_'.length + 22),
    });
    expect(event?.data.secret).toBeUndefined();
    expect(event?.data.verifier).toBeUndefined();
    expect(event?.data.seenAt).toBeUndefined();

    const response = await request
        .get('/api/admin/user/tokens')
        .expect('Content-Type', /json/)
        .expect(200);

    expect(response.body.pats).toHaveLength(1);
});

test('should create and authenticate a securely stored PAT by default', async () => {
    await app.request
        .post('/auth/demo/login')
        .send({ email: 'user@getunleash.io' })
        .expect(200);

    const { body } = await app.request
        .post('/api/admin/user/tokens')
        .send({
            description: 'secure PAT',
            expiresAt: tomorrow,
        })
        .set('Content-Type', 'application/json')
        .expect(201);

    expect(body.secret).toMatch(
        /^user:v2_[A-Za-z0-9_-]{22}_[A-Za-z0-9_-]{43}$/,
    );

    const storedToken = await db
        .rawDatabase('personal_access_tokens')
        .where({ id: body.id })
        .first();
    expect(storedToken.secret).toBeNull();
    expect(storedToken.selector).toHaveLength(22);
    expect(storedToken.verifier).toBeDefined();
    const found = await db.stores.accountStore.getAccountByTokenSelector(
        storedToken.selector,
    );
    expect(found?.account.accountToken).toEqual({
        id: body.id,
        type: 'personal',
    });

    const events = await db.stores.eventStore.getEvents();
    const event = events.find(
        (event) => event.type === 'pat-created' && event.data.id === body.id,
    );
    expect(event?.data).toMatchObject({
        id: body.id,
        secure: true,
        selector: storedToken.selector,
    });
    expect(event?.data.verifier).toBeUndefined();
    expect(event?.data.secret).toBeUndefined();
    expect(event?.data.seenAt).toBeUndefined();

    await app.request
        .get('/api/admin/user')
        .set('Authorization', body.secret)
        .expect(200)
        .expect((res) => {
            expect(res.body.user.email).toBe('user@getunleash.io');
        });

    await app.request.delete(`/api/admin/user/tokens/${body.id}`).expect(200);
});

test('should store a PAT as personal when the request body asks for another type', async () => {
    const { body } = await app.request
        .post('/api/admin/user/tokens')
        .send({ description: 'typed PAT', expiresAt: tomorrow, type: 'mcp' })
        .set('Content-Type', 'application/json')
        .expect(201);

    expect(body.type).toBe('personal');

    await app.request.delete(`/api/admin/user/tokens/${body.id}`).expect(200);
});

test('should store no type while token types are switched off', async () => {
    const patService = createPatService(
        db.rawDatabase,
        createTestConfig({
            experimental: { flags: { accountTokenType: false } },
        }),
    );

    const created = await patService.createAccountToken(
        {
            description: 'created with token types off',
            expiresAt: tomorrow.toISOString(),
        },
        1,
        'personal',
    );

    expect(created.type).toBeNull();

    await patStore.delete(created.id);
});

test('should delete the PAT', async () => {
    const description = 'pat to be deleted';
    const { request } = app;

    const { body } = await request
        .post('/api/admin/user/tokens')
        .send({
            description,
            expiresAt: tomorrow,
        })
        .set('Content-Type', 'application/json')
        .expect(201);

    const createdId = body.id;

    await request.delete(`/api/admin/user/tokens/${createdId}`).expect(200);

    const events = await db.stores.eventStore.getEvents();
    const event = events.find(
        (event) => event.type === 'pat-deleted' && event.data.id === createdId,
    );
    expect(event?.data).toMatchObject({
        id: createdId,
        description,
        expiresAt: body.expiresAt,
        secure: true,
    });
    expect(event?.data.seenAt).toBeUndefined();
});

test('should get all PATs', async () => {
    const { request } = app;

    const { body } = await request
        .get('/api/admin/user/tokens')
        .expect('Content-Type', /json/)
        .expect(200);

    expect(body.pats).toHaveLength(1);
    expect(body.pats[0].secret).toBeUndefined();
    expect(body.pats[0].id).toBeDefined();
    expect(body.pats[0].expiryWarning).toBeUndefined();
    expect(body.pats[0].type).toBe('personal');
});

test('should not allow deletion of other users PAT', async () => {
    const { request } = app;

    const deletionEventsBefore = (
        await db.stores.eventStore.getEvents()
    ).filter(
        (event) => event.type === 'pat-deleted' && event.data.id === firstId,
    );

    await app.request
        .post(`/auth/demo/login`)
        .send({
            email: 'user-second@getunleash.io',
        })
        .expect(200);

    await request.delete(`/api/admin/user/tokens/${firstId}`).expect(200);

    const deletionEventsAfter = (await db.stores.eventStore.getEvents()).filter(
        (event) => event.type === 'pat-deleted' && event.data.id === firstId,
    );
    expect(deletionEventsAfter).toHaveLength(deletionEventsBefore.length);

    await app.request
        .post(`/auth/demo/login`)
        .send({
            email: 'user@getunleash.io',
        })
        .expect(200);

    const { body } = await request
        .get('/api/admin/user/tokens')
        .expect('Content-Type', /json/)
        .expect(200);

    expect(body.pats).toHaveLength(1);
    expect(body.pats[0].secret).toBeUndefined();
});

test('should get only current user PATs', async () => {
    const { request } = app;

    await app.request
        .post(`/auth/demo/login`)
        .send({
            email: 'user-second@getunleash.io',
        })
        .expect(200);

    await request
        .post('/api/admin/user/tokens')
        .send({
            description: 'my pat',
            expiresAt: tomorrow,
        })
        .set('Content-Type', 'application/json')
        .expect(201);

    const { body } = await request
        .get('/api/admin/user/tokens')
        .expect('Content-Type', /json/)
        .expect(200);

    expect(body.pats).toHaveLength(1);
});

test('should fail creation of PAT with passed expiry', async () => {
    const { request } = app;

    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    await request
        .post('/api/admin/user/tokens')
        .send({
            description: 'my expired pat',
            expiresAt: yesterday,
        })
        .set('Content-Type', 'application/json')
        .expect(400);
});

test('should fail creation of PAT without a description', async () => {
    await app.request
        .post('/api/admin/user/tokens')
        .send({
            expiresAt: tomorrow,
        })
        .set('Content-Type', 'application/json')
        .expect(400);
});

test('should fail creation of PAT with a description that already exists for the current user', async () => {
    const description = 'duplicate description';

    await app.request
        .post('/api/admin/user/tokens')
        .send({
            description,
            expiresAt: tomorrow,
        })
        .set('Content-Type', 'application/json')
        .expect(201);

    await app.request
        .post('/api/admin/user/tokens')
        .send({
            description,
            expiresAt: tomorrow,
        })
        .set('Content-Type', 'application/json')
        .expect(409);
});

test('should not fail creation of PAT when a description already exists for another user PAT', async () => {
    const description = 'another duplicate description';

    await app.request
        .post('/api/admin/user/tokens')
        .send({
            description,
            expiresAt: tomorrow,
        })
        .set('Content-Type', 'application/json')
        .expect(201);

    await app.request
        .post(`/auth/demo/login`)
        .send({
            email: 'user-other@getunleash.io',
        })
        .expect(200);

    await app.request
        .post('/api/admin/user/tokens')
        .send({
            description,
            expiresAt: tomorrow,
        })
        .set('Content-Type', 'application/json')
        .expect(201);
});

test('should get user id 1', async () => {
    const appNames: (string | undefined)[] = [];
    const recordAppName = (data: { appName?: string }) =>
        appNames.push(data.appName);
    await app.request.post('/logout').expect(302);
    await app.services.instanceStatsService.getLabeledAppCounts();
    app.config.eventBus.on(REQUEST_TIME, recordAppName);

    await app.request
        .get('/api/admin/user')
        .set('Authorization', firstSecret)
        .set('unleash-appname', 'unleash-mcp')
        .expect(200)
        .expect((res) => {
            expect(res.body.user.email).toBe('user@getunleash.io');
            expect(res.body.user.id).toBe(1);
        });

    app.config.eventBus.off(REQUEST_TIME, recordAppName);
    expect(appNames).toEqual(['unleash-mcp']);
});

test('should be able to get projects', async () => {
    await app.request
        .get('/api/admin/projects')
        .set('Authorization', firstSecret)
        .expect(200);
});

test('should be able to create a toggle', async () => {
    await app.request
        .post('/api/admin/projects/default/features')
        .set('Authorization', firstSecret)
        .send({
            name: 'test-toggle',
            type: 'release',
        })
        .expect(201);
});

test('should not get user with invalid token', async () => {
    await app.request
        .get('/api/admin/user')
        .set('Authorization', 'randomtoken')
        .expect(401);
});

test('should let a token that is not an MCP token authenticate, create a PAT with the flag on and be deleted', async () => {
    const secret = 'user:existing-legacy-token';
    const token = await patStore.create(
        {
            description: 'existing legacy PAT',
            expiresAt: tomorrow.toISOString(),
        },
        { secret },
        1,
        undefined,
    );

    const account =
        await db.stores.accountStore.getAccountByPersonalAccessToken(secret);
    expect(account?.accountToken).toEqual({ id: token.id, type: undefined });

    await app.request
        .get('/api/admin/user')
        .set('Authorization', secret)
        .expect(200)
        .expect((res) => {
            expect(res.body.user.id).toBe(1);
        });
    const { body: createdPat } = await app.request
        .post('/api/admin/user/tokens')
        .set('Authorization', secret)
        .send({ description: 'created by a legacy PAT', expiresAt: tomorrow })
        .expect(201);
    await patStore.delete(createdPat.id);
    await app.request
        .delete(`/api/admin/user/tokens/${token.id}`)
        .set('Authorization', firstSecret)
        .expect(200);
    await app.request
        .get('/api/admin/user')
        .set('Authorization', secret)
        .expect(401);
});

test('should not get user with expired token', async () => {
    const secret = 'user:expired-token';

    await patStore.create(
        {
            id: 1,
            description: 'expired-token',
            expiresAt: '2020-01-01',
        },
        { secret },
        1,
        undefined,
    );

    await app.request
        .get('/api/admin/user')
        .set('Authorization', secret)
        .expect(401);
});

test('should refuse an MCP token creating a PAT, using an admin route, or listing or creating project API tokens', async () => {
    const appWithoutSession = await setupAppWithAuth(
        db.stores,
        { experimental: { flags: { restrictMcpToken: true } } },
        db.rawDatabase,
    );
    const mcpToken = await app.services.patService.createPat(
        { description: 'MCP token', expiresAt: tomorrow.toISOString() },
        1,
        'mcp',
        TEST_AUDIT_USER,
    );
    const personalToken = await app.services.patService.createPat(
        { description: 'personal token', expiresAt: tomorrow.toISOString() },
        1,
        'personal',
        TEST_AUDIT_USER,
    );

    try {
        const { body } = await appWithoutSession.request
            .post('/api/admin/user/tokens')
            .set('Authorization', mcpToken.secret!)
            .send({
                description: 'created by an MCP token',
                expiresAt: tomorrow,
            })
            .expect(403);

        expect(body.message).toBe(
            'A token from MCP sign-in cannot create PATs. Sign in to Unleash and create one there.',
        );

        const userList = await appWithoutSession.request
            .get('/api/admin/user-admin')
            .set('Authorization', mcpToken.secret!);
        const apiTokens = await appWithoutSession.request
            .get('/api/admin/api-tokens')
            .set('Authorization', mcpToken.secret!);
        const apiTokensWithPersonalToken = await appWithoutSession.request
            .get('/api/admin/api-tokens')
            .set('Authorization', personalToken.secret!);
        const projectApiTokens = await appWithoutSession.request
            .get('/api/admin/projects/default/api-tokens')
            .set('Authorization', mcpToken.secret!);
        const projectApiTokensWithPersonalToken =
            await appWithoutSession.request
                .get('/api/admin/projects/default/api-tokens')
                .set('Authorization', personalToken.secret!);
        const createdProjectApiToken = await appWithoutSession.request
            .post('/api/admin/projects/default/api-tokens')
            .set('Authorization', mcpToken.secret!)
            .send({ tokenName: 'created by an MCP token', type: 'client' });
        const createdProjectApiTokenWithPersonalToken =
            await appWithoutSession.request
                .post('/api/admin/projects/default/api-tokens')
                .set('Authorization', personalToken.secret!)
                .send({
                    tokenName: 'created by a personal token',
                    type: 'client',
                });

        const refusal = (permission: string) => ({
            status: 403,
            body: {
                name: 'ForbiddenError',
                message: `A token from MCP sign-in cannot perform actions that need the ${permission} permission. Sign in to Unleash and do it there.`,
            },
        });
        expect({
            userList,
            apiTokens,
            apiTokensWithPersonalToken,
            projectApiTokens,
            projectApiTokensWithPersonalToken,
            createdProjectApiToken,
            createdProjectApiTokenWithPersonalToken,
        }).toMatchObject({
            userList: refusal('ADMIN'),
            apiTokens: refusal('ADMIN'),
            apiTokensWithPersonalToken: { status: 200 },
            projectApiTokens: refusal('READ_PROJECT_API_TOKEN'),
            projectApiTokensWithPersonalToken: { status: 200 },
            createdProjectApiToken: refusal('CREATE_PROJECT_API_TOKEN'),
            createdProjectApiTokenWithPersonalToken: { status: 201 },
        });
    } finally {
        await patStore.delete(mcpToken.id);
        await patStore.delete(personalToken.id);
        await appWithoutSession.destroy();
    }
});
/** TODO: Make this run properly
test('should fail creation of PAT when PAT limit has been reached', async () => {
    const setup = await setupAppWithoutSupertest(db.stores);
    const address = setup.server.address();
    expect(address).not.toBeNull();
    expect(address).toHaveProperty('port');
    // @ts-expect-error We just checked that we do indeed have the port
    const baseUrl = `http://localhost:${address.port}`;

    const tokenCreations: Promise<any>[] = [];
    const tokenUrl = `${baseUrl}/api/admin/user/tokens`;
    for (let i = 0; i < PAT_LIMIT; i++) {
        tokenCreations.push(
            fetch(tokenUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    description: `my pat ${i}`,
                    expiresAt: tomorrow,
                }),
                credentials: 'include',
            }).catch((rej) => {
                console.log('Rejected');
            }),
        );
    }
    await Promise.all(tokenCreations);
    expect(tokenCreations).toHaveLength(PAT_LIMIT);
    const denied = await fetch(tokenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            description: `my pat ${PAT_LIMIT}`,
            expiresAt: tomorrow,
        }),
    });
    expect(denied.status).toBe(403);
    await setup.destroy();
});
*/
