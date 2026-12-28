import dbInit, {
    type ITestDb,
} from '../../../test/e2e/helpers/database-init.js';
import {
    type IUnleashTest,
    setupAppWithAuth,
} from '../../../test/e2e/helpers/test-helper.js';
import getLogger from '../../../test/fixtures/no-logger.js';
import { ApiTokenType } from '../../types/model.js';
import { DEFAULT_ENV } from '../../util/index.js';

let db: ITestDb;
let appWithFlag: IUnleashTest;
let appWithoutFlag: IUnleashTest;
let secret: string;

const sdkHeaders = {
    'unleash-appname': 'checkout',
    'unleash-sdk': 'unleash-node-sdk:6.1.0',
    'unleash-client-spec': '5.2.0',
};

const setup = (recordClientSdkUsage: boolean) =>
    setupAppWithAuth(
        db.stores,
        {
            experimental: {
                flags: {
                    recordClientSdkUsage,
                    recordClientSdkUsageAppNameHeader: true,
                },
            },
        },
        db.rawDatabase,
    );

const fetchFeatures = (
    app: IUnleashTest,
    headers: Record<string, string> = sdkHeaders,
) =>
    app.request
        .get('/api/client/features')
        .set(headers)
        .set('Authorization', secret);

const recordedApps = async (app: IUnleashTest) => {
    await app.services.clientSdkUsageService.flush();
    const rows = await db.rawDatabase('client_sdk_usage').select('app_name');
    return rows.map((row) => row.app_name).sort();
};

beforeAll(async () => {
    db = await dbInit('client_sdk_usage', getLogger);
    appWithFlag = await setup(true);
    appWithoutFlag = await setup(false);
    const token =
        await appWithFlag.services.apiTokenService.createApiTokenWithProjects({
            type: ApiTokenType.BACKEND,
            projects: ['default'],
            environment: DEFAULT_ENV,
            tokenName: 'client-sdk-usage',
        });
    secret = token.secret;
});

afterEach(async () => {
    await db.rawDatabase('client_sdk_usage').del();
});

afterAll(async () => {
    await appWithFlag.destroy();
    await appWithoutFlag.destroy();
    await db.destroy();
});

test('a features fetch is recorded with its headers and token', async () => {
    await fetchFeatures(appWithFlag).expect(200);
    await appWithFlag.services.clientSdkUsageService.flush();

    expect(await db.rawDatabase('client_sdk_usage').select()).toMatchObject([
        {
            environment: DEFAULT_ENV,
            token_projects: ['default'],
            app_name: 'checkout',
            sdk_name: 'unleash-node-sdk',
            sdk_version: '6.1.0',
            spec_version: '5.2.0',
            edge_spec_version: 'direct',
        },
    ]);
});

test('nothing is recorded with the flag off', async () => {
    await fetchFeatures(appWithoutFlag).expect(200);
    expect(await recordedApps(appWithoutFlag)).toEqual([]);
});

test('a poll answered with 304 is recorded', async () => {
    const { headers } = await fetchFeatures(appWithoutFlag).expect(200);
    await fetchFeatures(appWithFlag, {
        ...sdkHeaders,
        'unleash-appname': 'polling',
        'if-none-match': headers.etag,
    }).expect(304);

    expect(await recordedApps(appWithFlag)).toEqual(['polling']);
});

test("Edge's own fetches are not recorded", async () => {
    await fetchFeatures(appWithFlag, {
        ...sdkHeaders,
        'user-agent': 'unleash-edge-19.6.0',
    }).expect(200);

    expect(await recordedApps(appWithFlag)).toEqual([]);
});
