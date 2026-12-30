import dbInit, {
    type ITestDb,
} from '../../../test/e2e/helpers/database-init.js';
import {
    type IUnleashTest,
    setupAppWithCustomConfig,
} from '../../../test/e2e/helpers/test-helper.js';
import getLogger from '../../../test/fixtures/no-logger.js';
import { DEFAULT_ENV } from '../../util/index.js';
import { ClientSdkUsageStore } from './client-sdk-usage-store.js';

let db: ITestDb;
let appWithFlag: IUnleashTest;
let appWithoutFlag: IUnleashTest;

const path = (featureName: string) =>
    `/api/admin/projects/default/features/${featureName}/sdk-compatibility`;

const setup = (sdkCompatibilityWarnings: boolean) =>
    setupAppWithCustomConfig(
        db.stores,
        { experimental: { flags: { sdkCompatibilityWarnings } } },
        db.rawDatabase,
    );

beforeAll(async () => {
    db = await dbInit('sdk_compatibility_controller', getLogger);
    appWithFlag = await setup(true);
    appWithoutFlag = await setup(false);

    await appWithFlag.createFeature('office-only');
    await appWithFlag.addStrategyToFeatureEnv(
        {
            name: 'default',
            constraints: [
                {
                    contextName: 'remoteAddress',
                    operator: 'IN_CIDR',
                    values: ['10.0.0.0/8'],
                },
            ],
        },
        DEFAULT_ENV,
        'office-only',
    );
    await new ClientSdkUsageStore(db.rawDatabase).upsert([
        {
            environment: DEFAULT_ENV,
            tokenProjects: ['default'],
            appName: 'old-app',
            sdkName: 'unleash-node-sdk',
            sdkVersion: '6.1.0',
            specVersion: '5.2.0',
            edgeSpecVersion: 'direct',
            lastSeen: new Date('2026-12-10T10:00:00Z'),
        },
    ]);
});

afterAll(async () => {
    await appWithFlag.destroy();
    await appWithoutFlag.destroy();
    await db.destroy();
});

test('returns, per environment, the capabilities and the apps that cannot evaluate them', async () => {
    const { body } = await appWithFlag.request
        .get(path('office-only'))
        .expect(200);

    expect(body.environments).toHaveLength(2);
    expect(body.environments).toEqual(
        expect.arrayContaining([
            {
                environment: DEFAULT_ENV,
                capabilities: ['cidrOperator'],
                affected: [
                    {
                        appName: 'old-app',
                        sdkName: 'unleash-node-sdk',
                        sdkVersion: '6.1.0',
                        specVersion: '5.2.0',
                        edgeSpecVersion: 'direct',
                        lastSeen: '2026-12-10T10:00:00.000Z',
                        missing: ['cidrOperator'],
                    },
                ],
                unknown: [],
            },
            {
                environment: 'production',
                capabilities: [],
                affected: [],
                unknown: [],
            },
        ]),
    );
});

test('404 for a flag that does not exist', async () => {
    await appWithFlag.request.get(path('missing')).expect(404);
});

test('404 when sdkCompatibilityWarnings is off', async () => {
    await appWithoutFlag.request.get(path('office-only')).expect(404);
});
