import EventEmitter from 'events';
import dbInit, {
    type ITestDb,
} from '../../../test/e2e/helpers/database-init.js';
import getLogger from '../../../test/fixtures/no-logger.js';
import { DB_TIME } from '../../metric-events.js';
import { ClientSdkUsageReadModel } from './client-sdk-usage-read-model.js';
import {
    type ClientSdkUsage,
    ClientSdkUsageStore,
} from './client-sdk-usage-store.js';

let db: ITestDb;
let store: ClientSdkUsageStore;
let readModel: ClientSdkUsageReadModel;
let eventBus: EventEmitter;

const usage = (overrides: Partial<ClientSdkUsage>): ClientSdkUsage => ({
    environment: 'production',
    tokenProjects: ['payments'],
    appName: 'checkout',
    sdkName: 'unleash-node-sdk',
    sdkVersion: '6.1.0',
    specVersion: '5.2.0',
    edgeSpecVersion: 'direct',
    lastSeen: new Date('2026-12-10T10:00:00Z'),
    ...overrides,
});

const appNames = async (environment: string, project: string) =>
    (await readModel.getApplications(environment, project)).map(
        (application) => application.appName,
    );

beforeAll(async () => {
    db = await dbInit('client_sdk_usage_read_model', getLogger);
    store = new ClientSdkUsageStore(db.rawDatabase);
    eventBus = new EventEmitter();
    readModel = new ClientSdkUsageReadModel(db.rawDatabase, eventBus);
    await store.upsert([
        usage({ appName: 'checkout' }),
        usage({ appName: 'billing', tokenProjects: ['payments', 'search'] }),
        usage({ appName: 'everything', tokenProjects: ['*'] }),
        usage({ appName: 'search-only', tokenProjects: ['search'] }),
        usage({ appName: 'staging-app', environment: 'staging' }),
    ]);
});

afterAll(async () => {
    await db.destroy();
});

test('returns apps whose token covers the project, or all projects', async () => {
    expect(await appNames('production', 'payments')).toEqual([
        'billing',
        'checkout',
        'everything',
    ]);
});

test('an app whose token only covers another project is left out', async () => {
    expect(await appNames('production', 'search')).toEqual([
        'billing',
        'everything',
        'search-only',
    ]);
});

test('only the requested environment', async () => {
    expect(await appNames('staging', 'payments')).toEqual(['staging-app']);
});

test('returns what the warning needs', async () => {
    const [application] = await readModel.getApplications(
        'staging',
        'payments',
    );
    expect(application).toEqual({
        appName: 'staging-app',
        sdkName: 'unleash-node-sdk',
        sdkVersion: '6.1.0',
        specVersion: '5.2.0',
        edgeSpecVersion: 'direct',
        lastSeen: new Date('2026-12-10T10:00:00Z'),
    });
});

test('an app seen with two tokens that both cover the project is returned once, last seen at the later time', async () => {
    await store.upsert([
        usage({
            environment: 'development',
            tokenProjects: ['payments'],
            lastSeen: new Date('2026-12-10T10:00:00Z'),
        }),
        usage({
            environment: 'development',
            tokenProjects: ['*'],
            lastSeen: new Date('2026-12-11T10:00:00Z'),
        }),
    ]);

    expect(await readModel.getApplications('development', 'payments')).toEqual([
        {
            appName: 'checkout',
            sdkName: 'unleash-node-sdk',
            sdkVersion: '6.1.0',
            specVersion: '5.2.0',
            edgeSpecVersion: 'direct',
            lastSeen: new Date('2026-12-11T10:00:00Z'),
        },
    ]);
});

test('reports how long the query took', async () => {
    const timings: unknown[] = [];
    eventBus.on(DB_TIME, (timing) => timings.push(timing));

    await readModel.getApplications('production', 'payments');

    expect(timings).toEqual([
        expect.objectContaining({
            store: 'client-sdk-usage-read-model',
            action: 'getApplications',
            time: expect.any(Number),
        }),
    ]);
});
