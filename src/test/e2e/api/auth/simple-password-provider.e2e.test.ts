import { createTestConfig } from '../../../config/test-config.js';
import {
    type IUnleashConfig,
    type IUnleashStores,
    TEST_AUDIT_USER,
} from '../../../../lib/types/index.js';
import UserService from '../../../../lib/services/user-service.js';
import { AccessService } from '../../../../lib/services/access-service.js';
import type { IUser } from '../../../../lib/types/user.js';
import {
    type IUnleashTest,
    setupApp,
    setupAppWithCustomConfig,
} from '../../helpers/test-helper.js';
import dbInit, { type ITestDb } from '../../helpers/database-init.js';
import getLogger from '../../../fixtures/no-logger.js';
import { EmailService } from '../../../../lib/services/email-service.js';
import SessionService from '../../../../lib/services/session-service.js';
import { RoleName } from '../../../../lib/types/model.js';
import SettingService from '../../../../lib/features/settings/setting-service.js';
import { GroupService } from '../../../../lib/services/group-service.js';
import ResetTokenService from '../../../../lib/services/reset-token-service.js';
import { createEventsService } from '../../../../lib/features/index.js';
import { ResourceLimitsService } from '../../../../lib/features/resource-limits/resource-limits-service.js';

let app: IUnleashTest;
let stores: IUnleashStores;
let db: ITestDb;
const config: IUnleashConfig = createTestConfig({
    getLogger,
    server: {
        unleashUrl: 'http://localhost:3000',
        baseUriPath: '',
    },
    email: {
        host: 'test',
    },
});
const password = 'DtUYwi&l5I1KX4@Le';
let userService: UserService;
let adminUser: IUser;

beforeAll(async () => {
    db = await dbInit('simple_password_provider_api_serial', getLogger);
    stores = db.stores;
    app = await setupApp(stores);
    const eventService = createEventsService(db.rawDatabase, config);
    const groupService = new GroupService(stores, config, eventService);
    const accessService = new AccessService(
        stores,
        config,
        groupService,
        eventService,
    );
    const resetTokenService = new ResetTokenService(stores, config);
    const emailService = new EmailService(config);
    const sessionService = new SessionService(stores, config);
    const settingService = new SettingService(stores, config, eventService);
    const resourceLimitsService = new ResourceLimitsService(config);

    userService = new UserService(stores, config, {
        accessService,
        resetTokenService,
        emailService,
        eventService,
        sessionService,
        settingService,
        resourceLimitsService,
    });
    const adminRole = await accessService.getPredefinedRole(RoleName.ADMIN);
    adminUser = await userService.createUser(
        {
            username: 'admin@test.com',
            email: 'admin@test.com',
            rootRole: adminRole!.id,
            password: password,
        },
        TEST_AUDIT_USER,
    );
});

beforeEach(async () => {
    app = await setupApp(stores);
});

afterEach(async () => {
    await app.destroy();
});

afterAll(async () => {
    await db.destroy();
});

test('Can log in', async () => {
    await app.request
        .post('/auth/simple/login')
        .send({
            username: adminUser.username,
            password,
        })
        .expect(200);
});

test('Gets rate limited after 10 tries', async () => {
    for (const statusCode of [...Array(10).fill(200), 429]) {
        await app.request
            .post('/auth/simple/login')
            .send({
                username: adminUser.username,
                password,
            })
            .expect(statusCode);
    }
});

const loginAsAdminWithForwardedFor = (
    unleashApp: IUnleashTest,
    forwardedFor: string,
) =>
    unleashApp.request
        .post('/auth/simple/login')
        .set('X-Forwarded-For', forwardedFor)
        .send({
            username: adminUser.username,
            password,
        });

test('Rate limits the client address added by the trusted proxy, not the address the client forwards', async () => {
    const appBehindOneProxy = await setupAppWithCustomConfig(stores, {
        server: { trustProxy: 1 },
        rateLimiting: { simpleLoginMaxPerMinute: 1 },
    });

    await loginAsAdminWithForwardedFor(
        appBehindOneProxy,
        '198.51.100.1, 203.0.113.7',
    ).expect(200);
    await loginAsAdminWithForwardedFor(
        appBehindOneProxy,
        '198.51.100.2, 203.0.113.7',
    ).expect(429);
    await loginAsAdminWithForwardedFor(
        appBehindOneProxy,
        '198.51.100.1, 203.0.113.8',
    ).expect(200);

    await appBehindOneProxy.destroy();
});
