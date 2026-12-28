import { createHash } from 'node:crypto';
import { subDays } from 'date-fns';
import dbInit, {
    type ITestDb,
} from '../../../test/e2e/helpers/database-init.js';
import getLogger from '../../../test/fixtures/no-logger.js';
import {
    type ClientSdkUsage,
    ClientSdkUsageStore,
    scopeKeyOf,
} from './client-sdk-usage-store.js';

let db: ITestDb;
let store: ClientSdkUsageStore;

const now = new Date('2026-12-09T10:00:00Z');

const usage = (overrides: Partial<ClientSdkUsage> = {}): ClientSdkUsage => ({
    environment: 'production',
    tokenProjects: ['a', 'b'],
    appName: 'checkout',
    sdkName: 'unleash-node-sdk',
    sdkVersion: '6.1.0',
    specVersion: '5.2.0',
    edgeSpecVersion: 'direct',
    lastSeen: now,
    ...overrides,
});

beforeAll(async () => {
    db = await dbInit('client_sdk_usage_store', getLogger);
    store = new ClientSdkUsageStore(db.rawDatabase);
});

afterEach(async () => {
    await db.rawDatabase('client_sdk_usage').del();
});

afterAll(async () => {
    await db.destroy();
});

test('upserting the same key keeps one row with the later time', async () => {
    await store.upsert([usage({ lastSeen: subDays(now, 1) })]);
    await store.upsert([usage()]);
    await store.upsert([usage({ lastSeen: subDays(now, 2) })]);

    expect(await store.getAll()).toEqual([usage()]);
});

test('the same key twice in one upsert keeps one row with the later time', async () => {
    await store.upsert([usage(), usage({ lastSeen: subDays(now, 1) })]);

    expect(await store.getAll()).toEqual([usage()]);
});

test('the same projects in a different order are the same row', async () => {
    await store.upsert([usage({ tokenProjects: ['b', 'a'] })]);
    await store.upsert([usage({ tokenProjects: ['a', 'b'] })]);

    expect(await store.getAll()).toEqual([
        usage({ tokenProjects: ['a', 'b'] }),
    ]);
});

test('a token with many projects can be stored', async () => {
    const manyProjects = Array.from({ length: 150 }, (_, index) =>
        createHash('md5').update(`project-${index}`).digest('hex').slice(0, 30),
    );

    await store.upsert([usage({ tokenProjects: manyProjects })]);

    expect(await store.getAll()).toEqual([
        usage({ tokenProjects: [...manyProjects].sort() }),
    ]);
});

test('an upsert larger than one insert batch stores every key once with its latest time', async () => {
    const uniqueKeys = Array.from({ length: 1001 }, (_, index) =>
        usage({ appName: `app-${index}`, lastSeen: subDays(now, 1) }),
    );

    await store.upsert([...uniqueKeys, usage({ appName: 'app-0' })]);

    const stored = await store.getAll();
    expect(stored).toHaveLength(1001);
    expect(stored.find((entry) => entry.appName === 'app-0')?.lastSeen).toEqual(
        now,
    );
});

test('a different value in any key column is a different row', async () => {
    await store.upsert([
        usage(),
        usage({ tokenProjects: ['*'] }),
        usage({ specVersion: 'none' }),
        usage({ edgeSpecVersion: '5.2.0' }),
    ]);

    expect(await store.getAll()).toHaveLength(4);
});

test('deleteNotSeenSince removes only older rows', async () => {
    await store.upsert([
        usage({ appName: 'old', lastSeen: subDays(now, 91) }),
        usage({ appName: 'recent', lastSeen: subDays(now, 89) }),
    ]);

    await store.deleteNotSeenSince(subDays(now, 90));

    expect((await store.getAll()).map((entry) => entry.appName)).toEqual([
        'recent',
    ]);
});

test('getAppNamesByScope returns the distinct app names stored for each scope', async () => {
    await store.upsert([
        usage({ appName: 'checkout' }),
        usage({ appName: 'checkout', sdkVersion: '6.2.0' }),
        usage({ appName: 'payments', tokenProjects: ['b', 'a'] }),
        usage({ appName: 'other-projects', tokenProjects: ['a'] }),
        usage({ appName: 'other-environment', environment: 'development' }),
    ]);

    const development = {
        environment: 'development',
        tokenProjects: ['a', 'b'],
    };
    const production = { environment: 'production', tokenProjects: ['b', 'a'] };
    const staging = { environment: 'staging', tokenProjects: ['a', 'b'] };
    const appNames = await store.getAppNamesByScope([
        development,
        production,
        staging,
    ]);

    expect(appNames.get(scopeKeyOf(development))).toEqual([
        'other-environment',
    ]);
    expect(appNames.get(scopeKeyOf(production))?.sort()).toEqual([
        'checkout',
        'payments',
    ]);
    expect(appNames.get(scopeKeyOf(staging))).toEqual([]);
});

test('getAppNamesByScope with no scopes returns nothing', async () => {
    expect(await store.getAppNamesByScope([])).toEqual(new Map());
});
