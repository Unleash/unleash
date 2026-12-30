import dbInit, {
    type ITestDb,
} from '../../../test/e2e/helpers/database-init.js';
import {
    type IUnleashTest,
    setupAppWithCustomConfig,
} from '../../../test/e2e/helpers/test-helper.js';
import getLogger from '../../../test/fixtures/no-logger.js';
import { DEFAULT_ENV } from '../../util/index.js';
import {
    type ClientSdkUsage,
    ClientSdkUsageStore,
} from './client-sdk-usage-store.js';

let db: ITestDb;
let app: IUnleashTest;

const usage = (appName: string, specVersion: string): ClientSdkUsage => ({
    environment: DEFAULT_ENV,
    tokenProjects: ['default'],
    appName,
    sdkName: 'unleash-node-sdk',
    sdkVersion: '6.1.0',
    specVersion,
    edgeSpecVersion: 'direct',
    lastSeen: new Date('2026-12-10T10:00:00Z'),
});

const cidrStrategy = {
    name: 'default',
    constraints: [
        {
            contextName: 'remoteAddress',
            operator: 'IN_CIDR' as const,
            values: ['10.0.0.0/8'],
        },
    ],
};

beforeAll(async () => {
    db = await dbInit('sdk_compatibility_service', getLogger);
    app = await setupAppWithCustomConfig(db.stores, {}, db.rawDatabase);

    await app.createFeature('office-only');
    await app.addStrategyToFeatureEnv(cidrStrategy, DEFAULT_ENV, 'office-only');
    await app.createFeature('office-only-v2');
    const { body: officeSegment } = await app.createSegment({
        name: 'office',
        constraints: cidrStrategy.constraints,
    });
    await app.createFeature('office-by-segment');
    await app.addStrategyToFeatureEnv(
        { name: 'default', segments: [officeSegment.id] },
        DEFAULT_ENV,
        'office-by-segment',
    );
    await app.createFeature('plain');
    await app.addStrategyToFeatureEnv(
        { name: 'default' },
        DEFAULT_ENV,
        'plain',
    );

    await new ClientSdkUsageStore(db.rawDatabase).upsert([
        usage('old-app', '5.2.0'),
        usage('new-app', '6.1.0'),
        usage('no-header', 'none'),
    ]);
});

afterAll(async () => {
    await app.destroy();
    await db.destroy();
});

const getCompatibilityForFeature = (featureName: string) =>
    app.services.sdkCompatibilityService.getCompatibilityForFeature(
        featureName,
        'default',
    );

const getCompatibilityForFeatureIn = async (
    featureName: string,
    environment: string,
) =>
    (await getCompatibilityForFeature(featureName))?.find(
        (compatibility) => compatibility.environment === environment,
    );

test('every environment of the flag gets a result', async () => {
    const result = await getCompatibilityForFeature('office-only');

    expect(
        result
            ?.map(({ environment, capabilities }) => ({
                environment,
                capabilities,
            }))
            .sort((first, second) =>
                first.environment.localeCompare(second.environment),
            ),
    ).toEqual([
        { environment: DEFAULT_ENV, capabilities: ['cidrOperator'] },
        { environment: 'production', capabilities: [] },
    ]);
});

test('a flag with a CIDR constraint lists the apps that cannot evaluate it', async () => {
    const result = await getCompatibilityForFeatureIn(
        'office-only',
        DEFAULT_ENV,
    );

    expect(result?.capabilities).toEqual(['cidrOperator']);
    expect(
        result?.affected.map(({ appName, missing }) => ({ appName, missing })),
    ).toEqual([{ appName: 'old-app', missing: ['cidrOperator'] }]);
    expect(result?.unknown.map(({ appName }) => appName)).toEqual([
        'no-header',
    ]);
});

test('a flag that needs no capability lists no apps', async () => {
    expect(await getCompatibilityForFeatureIn('plain', DEFAULT_ENV)).toEqual({
        environment: DEFAULT_ENV,
        capabilities: [],
        affected: [],
        unknown: [],
    });
});

test('another flag sharing the name prefix does not count', async () => {
    expect(
        (await getCompatibilityForFeatureIn('office-only-v2', DEFAULT_ENV))
            ?.capabilities,
    ).toEqual([]);
});

test('a flag that does not exist returns nothing', async () => {
    expect(await getCompatibilityForFeature('missing')).toBeUndefined();
});

test('a CIDR constraint inside a segment counts like one on the strategy', async () => {
    const result = await getCompatibilityForFeatureIn(
        'office-by-segment',
        DEFAULT_ENV,
    );

    expect(result?.capabilities).toEqual(['cidrOperator']);
    expect(
        result?.affected.map(({ appName, missing }) => ({ appName, missing })),
    ).toEqual([{ appName: 'old-app', missing: ['cidrOperator'] }]);
});

test('a flag in a project without environments has nothing to check', async () => {
    await db.stores.projectStore.create({
        id: 'no-environments',
        name: 'No environments',
    });
    await app.createFeature('without-environments', 'no-environments');

    expect(
        await app.services.sdkCompatibilityService.getCompatibilityForFeature(
            'without-environments',
            'no-environments',
        ),
    ).toEqual([]);
});

test('a flag from another project returns nothing', async () => {
    expect(
        await app.services.sdkCompatibilityService.getCompatibilityForFeature(
            'office-only',
            'no-environments',
        ),
    ).toBeUndefined();
});
