import dbInit, {
    type ITestDb,
} from '../../../test/e2e/helpers/database-init.js';
import {
    createUserWithRootRole,
    type IUnleashTest,
    setupAppWithAuth,
} from '../../../test/e2e/helpers/test-helper.js';
import getLogger from '../../../test/fixtures/no-logger.js';
import { ApiTokenType } from '../../types/model.js';
import { RoleName, TEST_AUDIT_USER } from '../../types/index.js';
import { validateSchema } from '../../openapi/validate.js';
import { userSettingsSchema } from '../../openapi/spec/user-settings-schema.js';
import {
    MAX_KEY_LENGTH,
    MAX_ROWS_PER_USER,
    MAX_SAVE_SIZE_BYTES,
} from './user-settings-service.js';

let app: IUnleashTest;
let db: ITestDb;

beforeAll(async () => {
    db = await dbInit('user_settings', getLogger);
    app = await setupAppWithAuth(
        db.stores,
        { experimental: { flags: { userSettings: true } } },
        db.rawDatabase,
    );
});

afterAll(async () => {
    await app.destroy();
    await db.destroy();
});

const saveSettings = (body: object) =>
    app.request
        .put('/api/admin/user/settings')
        .set('Content-Type', 'application/json')
        .send(body);

const loadSettings = () => app.request.get('/api/admin/user/settings');

const bodyOfSize = (bytes: number) => {
    const overhead = Buffer.byteLength(
        JSON.stringify({ settings: { 'unleash-theme': { value: '' } } }),
    );
    return {
        settings: { 'unleash-theme': { value: 'x'.repeat(bytes - overhead) } },
    };
};

// Token tests run before any login, because the agent's session cookie would take precedence over the token.
test('refuses a signed-out caller', async () => {
    await saveSettings({
        settings: { 'unleash-theme': { value: 'dark' } },
    }).expect(401);
});

test('refuses to load the settings of a signed-out caller', async () => {
    await loadSettings().expect(401);
});

test('refuses an admin API token, which has no user', async () => {
    const adminToken =
        await app.services.apiTokenService.createApiTokenWithProjects({
            type: ApiTokenType.ADMIN,
            projects: ['*'],
            environment: '*',
            tokenName: 'admin-token',
        });

    await saveSettings({
        settings: { 'unleash-theme': { value: 'dark' } },
    })
        .set('Authorization', adminToken.secret)
        .expect(403);
});

test('refuses to load settings for an admin API token', async () => {
    const adminToken =
        await app.services.apiTokenService.createApiTokenWithProjects({
            type: ApiTokenType.ADMIN,
            projects: ['*'],
            environment: '*',
            tokenName: 'admin-load-token',
        });

    await loadSettings().set('Authorization', adminToken.secret).expect(403);
});

test('accepts a personal access token of a user', async () => {
    const user = await createUserWithRootRole({
        app,
        stores: db.stores,
        email: 'pat-owner@getunleash.io',
        roleName: RoleName.VIEWER,
    });
    const { secret } = await app.services.patService.createPat(
        {
            description: 'user settings',
            expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        },
        user.id,
        'personal',
        TEST_AUDIT_USER,
    );

    await saveSettings({
        settings: { 'unleash-theme': { value: 'dark' } },
    })
        .set('Authorization', String(secret))
        .expect(204);
    await loadSettings().set('Authorization', String(secret)).expect(200);
});

test('answers 404 while userSettings is off', async () => {
    const disabledApp = await setupAppWithAuth(db.stores, {}, db.rawDatabase);
    try {
        await disabledApp.request
            .post('/auth/demo/login')
            .send({ email: 'flag-off@getunleash.io' })
            .expect(200);
        await disabledApp.request
            .put('/api/admin/user/settings')
            .set('Content-Type', 'application/json')
            .send({ settings: { 'unleash-theme': { value: 'dark' } } })
            .expect(404);
        await disabledApp.request.get('/api/admin/user/settings').expect(404);
    } finally {
        await disabledApp.destroy();
    }
});

describe('signed in', () => {
    let signedInUserId: number;

    beforeAll(async () => {
        const { body } = await app.request
            .post('/auth/demo/login')
            .send({ email: 'settings@getunleash.io' })
            .expect(200);
        signedInUserId = body.id;
    });

    test('loads empty settings of the signed-in user', async () => {
        const { body } = await loadSettings()
            .expect(200)
            .expect('Content-Type', /json/);

        expect(body).toEqual({ settings: {} });
        expect(validateSchema(userSettingsSchema.$id, body)).toBeUndefined();
    });

    test('saves the settings of the signed-in user', async () => {
        await saveSettings({
            settings: {
                'unleash-theme': { value: 'dark' },
                'feedback-module-survey-grace:v1': {
                    value: true,
                    expiresAt: '2026-12-01T12:00:00.000Z',
                },
            },
        }).expect(204);

        expect(
            await db
                .rawDatabase('user_settings')
                .where('user_id', signedInUserId)
                .orderBy('key')
                .select('key', 'value', 'expires_at as expiresAt'),
        ).toEqual([
            {
                key: 'feedback-module-survey-grace:v1',
                value: true,
                expiresAt: new Date('2026-12-01T12:00:00.000Z'),
            },
            { key: 'unleash-theme', value: 'dark', expiresAt: null },
        ]);
    });

    test('loads the unexpired settings the signed-in user saved', async () => {
        await saveSettings({
            settings: {
                'unleash-theme': { value: 'light' },
                'navigation-mode:v1': { value: null },
                'onboarding-tour:v1': {
                    value: ['done'],
                    expiresAt: '2999-01-01T00:00:00.000Z',
                },
                'feedback-module-survey-grace:v1': {
                    value: true,
                    expiresAt: '2000-01-01T00:00:00.000Z',
                },
            },
        }).expect(204);

        const { body } = await loadSettings().expect(200);

        expect(body).toEqual({
            settings: {
                'unleash-theme': { value: 'light' },
                'navigation-mode:v1': { value: null },
                'onboarding-tour:v1': {
                    value: ['done'],
                    expiresAt: '2999-01-01T00:00:00.000Z',
                },
            },
        });
        expect(validateSchema(userSettingsSchema.$id, body)).toBeUndefined();
    });

    test.each([
        ['without settings', {}],
        ['with an unknown top-level field', { settings: {}, extra: true }],
        ['with an entry missing its value', { settings: { theme: {} } }],
        [
            'with a null expiry',
            { settings: { theme: { value: 'dark', expiresAt: null } } },
        ],
        [
            'with an expiry that is not a date-time',
            { settings: { theme: { value: 'dark', expiresAt: 'tomorrow' } } },
        ],
        [
            'with an unknown field in an entry',
            { settings: { theme: { value: 'dark', ttl: 1000 } } },
        ],
    ])('refuses a body %s', async (_, body) => {
        await saveSettings(body).expect(400);
    });

    test('refuses a key over the length limit with the reason', async () => {
        const { body } = await saveSettings({
            settings: { ['k'.repeat(MAX_KEY_LENGTH + 1)]: { value: 'dark' } },
        }).expect(400);

        expect(body).toMatchObject({
            details: [
                {
                    message: `Setting keys can't be longer than ${MAX_KEY_LENGTH} characters.`,
                },
            ],
        });
    });

    test('accepts a body at the save size limit', async () => {
        await saveSettings(bodyOfSize(MAX_SAVE_SIZE_BYTES)).expect(204);
    });

    test('refuses a body over the save size limit and changes nothing', async () => {
        await db
            .rawDatabase('user_settings')
            .where('user_id', signedInUserId)
            .delete();
        await saveSettings({
            settings: { 'unleash-theme': { value: 'dark' } },
        }).expect(204);

        await saveSettings(bodyOfSize(MAX_SAVE_SIZE_BYTES + 1)).expect(413);

        expect(
            await db
                .rawDatabase('user_settings')
                .where('user_id', signedInUserId)
                .select('key', 'value', 'expires_at as expiresAt'),
        ).toEqual([{ key: 'unleash-theme', value: 'dark', expiresAt: null }]);
    });

    test('refuses a save over the row limit with the reason', async () => {
        const settings = Object.fromEntries(
            Array.from({ length: MAX_ROWS_PER_USER + 1 }, (_, i) => [
                `s${i}`,
                { value: null },
            ]),
        );

        const { body } = await saveSettings({ settings }).expect(400);

        expect(body).toMatchObject({
            details: [
                {
                    message: `Failed to create user settings. You can't create more than the established limit of ${MAX_ROWS_PER_USER}.`,
                },
            ],
        });
    });
});
