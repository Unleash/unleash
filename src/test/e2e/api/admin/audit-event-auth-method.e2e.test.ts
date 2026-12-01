import dbInit, { type ITestDb } from '../../helpers/database-init.js';
import {
    type IUnleashTest,
    setupAppWithAuth,
} from '../../helpers/test-helper.js';
import getLogger from '../../../fixtures/no-logger.js';
import { RoleName, TEST_AUDIT_USER } from '../../../../lib/types/index.js';

let app: IUnleashTest;
let db: ITestDb;

beforeAll(async () => {
    db = await dbInit('audit_event_auth_method_serial', getLogger);
    app = await setupAppWithAuth(
        db.stores,
        { experimental: { flags: { accountTokenType: true } } },
        db.rawDatabase,
    );
});

afterAll(async () => {
    await app.destroy();
    await db.destroy();
});

test('records the account token a change was made with on its event', async () => {
    const user = await app.services.userService.createUser(
        { email: 'token-owner@getunleash.io', rootRole: RoleName.EDITOR },
        TEST_AUDIT_USER,
    );
    const token = await app.services.patService.createPat(
        { description: 'personal token', expiresAt: '2099-01-01T00:00:00Z' },
        user.id,
        'personal',
        TEST_AUDIT_USER,
    );
    const tokenWithoutType = await app.services.patService.createPat(
        {
            description: 'token without a type',
            expiresAt: '2099-01-01T00:00:00Z',
        },
        user.id,
        undefined,
        TEST_AUDIT_USER,
    );

    await app
        .createFeature('made-with-a-token')
        .set('Authorization', token.secret!);
    await app
        .createFeature('made-with-a-token-without-a-type')
        .set('Authorization', tokenWithoutType.secret!);
    await app.login({ email: user.email! });
    await app.createFeature('made-in-a-session');

    const featureCreatedEvents = await db
        .rawDatabase('events')
        .select('feature_name', 'auth_method', 'auth_token_id')
        .where({ type: 'feature-created' })
        .orderBy('id', 'asc');
    expect(featureCreatedEvents).toEqual([
        {
            feature_name: 'made-with-a-token',
            auth_method: 'personal',
            auth_token_id: token.id.toString(),
        },
        {
            feature_name: 'made-with-a-token-without-a-type',
            auth_method: null,
            auth_token_id: tokenWithoutType.id.toString(),
        },
        {
            feature_name: 'made-in-a-session',
            auth_method: null,
            auth_token_id: null,
        },
    ]);
});
