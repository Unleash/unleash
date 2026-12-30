import ClientInstanceService from './instance-service.js';
import type { IClientApp } from '../../../types/model.js';
import FakeEventStore from '../../../../test/fixtures/fake-event-store.js';
import { FakeApplicationFlagsReadModel } from './fake-application-flags-read-model.js';
import { FakeApplicationConnectionsReadModel } from './fake-application-connections-read-model.js';
import { createTestConfig } from '../../../../test/config/test-config.js';
import { FakePrivateProjectChecker } from '../../private-project/fakePrivateProjectChecker.js';
import type { ProjectAccess } from '../../private-project/privateProjectStore.js';
import type {
    IClientApplicationsStore,
    IUnleashConfig,
    IUnleashStores,
} from '../../../types/index.js';
import FakeClientMetricsStoreV2 from '../client-metrics/fake-client-metrics-store-v2.js';
import FakeStrategiesStore from '../../../../test/fixtures/fake-strategies-store.js';
import FakeFeatureToggleStore from '../../feature-toggle/fakes/fake-feature-toggle-store.js';
import type { IApplicationOverview } from './models.js';

import { vi } from 'vitest';
import { CLIENT_REGISTER } from '../../../events/index.js';
import createStores from '../../../../test/fixtures/store.js';

let config: IUnleashConfig;
beforeAll(() => {
    config = createTestConfig({});
});

test('NUL in a registration does not block valid applications and instances', async () => {
    const stores = createStores();
    const saveApplications = vi.spyOn(
        stores.clientApplicationsStore,
        'bulkUpsert',
    );
    const saveInstances = vi.spyOn(stores.clientInstanceStore, 'bulkUpsert');
    const service = new ClientInstanceService(
        stores,
        config,
        new FakePrivateProjectChecker(),
    );

    await service.registerBackendClient(
        { appName: 'backend\0', started: new Date(), interval: 10 },
        '127.0.0.1',
        'default',
    );
    service.registerFrontendClient({
        appName: 'frontend',
        instanceId: 'frontend-instance',
        sdkVersion: 'unleash-js-sdk:3.8.0',
        sdkType: 'frontend',
        environment: 'default',
        projects: ['project\0'],
    });
    await service.registerInstance(
        { appName: 'metrics', instanceId: 'metrics-instance\0' },
        '127.0.0.1',
        'default',
    );
    await service.registerInstance(
        { appName: 'valid', instanceId: 'valid-instance' },
        '127.0.0.1',
        'default',
    );

    await service.bulkAdd();

    const validRegistration = expect.objectContaining({ appName: 'valid' });
    expect(saveApplications).toHaveBeenCalledExactlyOnceWith([
        validRegistration,
    ]);
    expect(saveInstances).toHaveBeenCalledExactlyOnceWith([validRegistration]);
});

test('failed application deletion leaves instance records untouched', async () => {
    const stores = createStores();
    const error = new Error('Application cannot be deleted while it is in use');
    vi.spyOn(stores.clientApplicationsStore, 'delete').mockRejectedValue(error);
    const deleteInstances = vi.spyOn(
        stores.clientInstanceStore,
        'deleteForApplication',
    );
    const service = new ClientInstanceService(
        stores,
        config,
        new FakePrivateProjectChecker(),
    );

    await expect(service.deleteApplication('referenced-app')).rejects.toBe(
        error,
    );
    expect(deleteInstances).not.toHaveBeenCalled();
});

test('Multiple registrations of same appname and instanceid within same time period should only cause one registration', async () => {
    const appStoreSpy = vi.fn();
    const bulkSpy = vi.fn();
    const clientApplicationsStore: any = {
        bulkUpsert: appStoreSpy,
    };
    const clientInstanceStore: any = {
        bulkUpsert: bulkSpy,
    };
    const clientMetrics = new ClientInstanceService(
        {
            clientMetricsStoreV2: new FakeClientMetricsStoreV2(),
            strategyStore: new FakeStrategiesStore(),
            featureToggleStore: new FakeFeatureToggleStore(),
            clientApplicationsStore,
            clientInstanceStore,
            eventStore: new FakeEventStore(),
            applicationFlagsReadModel: new FakeApplicationFlagsReadModel(),
            applicationConnectionsReadModel:
                new FakeApplicationConnectionsReadModel(),
        },
        config,
        new FakePrivateProjectChecker(),
    );
    const client1: IClientApp = {
        appName: 'test_app',
        instanceId: 'ava',
        strategies: [{ name: 'defaullt' }],
        started: new Date(),
        interval: 10,
    };
    await clientMetrics.registerBackendClient(client1, '127.0.0.1', 'default');
    await clientMetrics.registerBackendClient(client1, '127.0.0.1', 'default');
    await clientMetrics.registerBackendClient(client1, '127.0.0.1', 'default');
    await clientMetrics.registerBackendClient(client1, '127.0.0.1', 'default');

    await clientMetrics.bulkAdd(); // in prod called by a SchedulerService

    expect(appStoreSpy).toHaveBeenCalledTimes(1);
    expect(bulkSpy).toHaveBeenCalledTimes(1);

    const registrations: IClientApp[] = appStoreSpy.mock
        .calls[0][0] as IClientApp[];

    expect(registrations.length).toBe(1);
    expect(registrations[0].appName).toBe(client1.appName);
    expect(registrations[0].instanceId).toBe(client1.instanceId);
    expect(registrations[0].started).toBe(client1.started);
    expect(registrations[0].interval).toBe(client1.interval);

    vi.useRealTimers();
});

test('Multiple unique clients causes multiple registrations', async () => {
    const appStoreSpy = vi.fn();
    const bulkSpy = vi.fn();
    const clientApplicationsStore: any = {
        bulkUpsert: appStoreSpy,
    };
    const clientInstanceStore: any = {
        bulkUpsert: bulkSpy,
    };

    const clientMetrics = new ClientInstanceService(
        {
            clientMetricsStoreV2: new FakeClientMetricsStoreV2(),
            strategyStore: new FakeStrategiesStore(),
            featureToggleStore: new FakeFeatureToggleStore(),
            clientApplicationsStore,
            clientInstanceStore,
            eventStore: new FakeEventStore(),
            applicationFlagsReadModel: new FakeApplicationFlagsReadModel(),
            applicationConnectionsReadModel:
                new FakeApplicationConnectionsReadModel(),
        },
        config,
        new FakePrivateProjectChecker(),
    );
    const client1 = {
        appName: 'test_app',
        instanceId: 'client1',
        strategies: [{ name: 'defaullt' }],
        started: new Date(),
        interval: 10,
    };
    const client2 = {
        appName: 'test_app_2',
        instanceId: 'client2',
        strategies: [{ name: 'defaullt' }],
        started: new Date(),
        interval: 10,
    };
    await clientMetrics.registerBackendClient(client1, '127.0.0.1', 'default');
    await clientMetrics.registerBackendClient(client1, '127.0.0.1', 'default');
    await clientMetrics.registerBackendClient(client1, '127.0.0.1', 'default');
    await clientMetrics.registerBackendClient(client2, '127.0.0.1', 'default');
    await clientMetrics.registerBackendClient(client2, '127.0.0.1', 'default');
    await clientMetrics.registerBackendClient(client2, '127.0.0.1', 'default');

    await clientMetrics.bulkAdd(); // in prod called by a SchedulerService
    const registrations: IClientApp[] = appStoreSpy.mock
        .calls[0][0] as IClientApp[];

    expect(registrations.length).toBe(2);
});

test('Same client registered outside of dedup interval will be registered twice', async () => {
    const appStoreSpy = vi.fn();
    const bulkSpy = vi.fn();
    const clientApplicationsStore: any = {
        bulkUpsert: appStoreSpy,
    };
    const clientInstanceStore: any = {
        bulkUpsert: bulkSpy,
    };

    const clientMetrics = new ClientInstanceService(
        {
            clientMetricsStoreV2: new FakeClientMetricsStoreV2(),
            strategyStore: new FakeStrategiesStore(),
            featureToggleStore: new FakeFeatureToggleStore(),
            clientApplicationsStore,
            clientInstanceStore,
            eventStore: new FakeEventStore(),
            applicationFlagsReadModel: new FakeApplicationFlagsReadModel(),
            applicationConnectionsReadModel:
                new FakeApplicationConnectionsReadModel(),
        },
        config,
        new FakePrivateProjectChecker(),
    );
    const client1 = {
        appName: 'test_app',
        instanceId: 'client1',
        strategies: [{ name: 'defaullt' }],
        started: new Date(),
        interval: 10,
    };
    await clientMetrics.registerBackendClient(client1, '127.0.0.1', 'default');
    await clientMetrics.registerBackendClient(client1, '127.0.0.1', 'default');
    await clientMetrics.registerBackendClient(client1, '127.0.0.1', 'default');

    await clientMetrics.bulkAdd(); // in prod called by a SchedulerService

    await clientMetrics.registerBackendClient(client1, '127.0.0.1', 'default');
    await clientMetrics.registerBackendClient(client1, '127.0.0.1', 'default');
    await clientMetrics.registerBackendClient(client1, '127.0.0.1', 'default');

    await clientMetrics.bulkAdd(); // in prod called by a SchedulerService

    expect(appStoreSpy).toHaveBeenCalledTimes(2);
    expect(bulkSpy).toHaveBeenCalledTimes(2);

    const firstRegistrations = appStoreSpy.mock.calls[0][0][0];
    const secondRegistrations = appStoreSpy.mock.calls[1][0][0];

    expect(firstRegistrations.appName).toBe(secondRegistrations.appName);
    expect(firstRegistrations.instanceId).toBe(secondRegistrations.instanceId);
});

test('No registrations during a time period will not call stores', async () => {
    const appStoreSpy = vi.fn();
    const bulkSpy = vi.fn();
    const clientApplicationsStore: any = {
        bulkUpsert: appStoreSpy,
    };
    const clientInstanceStore: any = {
        bulkUpsert: bulkSpy,
    };
    const clientMetrics = new ClientInstanceService(
        {
            clientMetricsStoreV2: new FakeClientMetricsStoreV2(),
            strategyStore: new FakeStrategiesStore(),
            featureToggleStore: new FakeFeatureToggleStore(),
            clientApplicationsStore,
            clientInstanceStore,
            eventStore: new FakeEventStore(),
            applicationFlagsReadModel: new FakeApplicationFlagsReadModel(),
            applicationConnectionsReadModel:
                new FakeApplicationConnectionsReadModel(),
        },
        config,
        new FakePrivateProjectChecker(),
    );

    await clientMetrics.bulkAdd(); // in prod called by a SchedulerService

    expect(appStoreSpy).toHaveBeenCalledTimes(0);
    expect(bulkSpy).toHaveBeenCalledTimes(0);
});

test('restores a failed batch without overwriting newer registrations', async () => {
    let clientMetrics: ClientInstanceService;
    const instanceStoreSpy = vi.fn(async () => {
        await clientMetrics.registerInstance(
            { appName: 'test-app', instanceId: 'test-instance' },
            'new-client-ip',
            'new-environment',
        );
        throw new Error('deadlock detected');
    });
    clientMetrics = new ClientInstanceService(
        {
            clientMetricsStoreV2: new FakeClientMetricsStoreV2(),
            strategyStore: new FakeStrategiesStore(),
            featureToggleStore: new FakeFeatureToggleStore(),
            clientApplicationsStore: { bulkUpsert: vi.fn() } as any,
            clientInstanceStore: { bulkUpsert: instanceStoreSpy } as any,
            eventStore: new FakeEventStore(),
            applicationFlagsReadModel: new FakeApplicationFlagsReadModel(),
            applicationConnectionsReadModel:
                new FakeApplicationConnectionsReadModel(),
        },
        config,
        new FakePrivateProjectChecker(),
    );

    await clientMetrics.registerInstance(
        { appName: 'test-app', instanceId: 'test-instance' },
        'old-client-ip',
        'old-environment',
    );
    await clientMetrics.bulkAdd();

    expect(clientMetrics.seenClients['test-app_test-instance']).toMatchObject({
        appName: 'test-app',
        instanceId: 'test-instance',
        clientIp: 'new-client-ip',
        environment: 'new-environment',
    });
});

test('registrations without an app name are ignored without dropping valid registrations', async () => {
    const appStoreSpy = vi.fn();
    const instanceStoreSpy = vi.fn();
    const clientMetrics = new ClientInstanceService(
        {
            clientMetricsStoreV2: new FakeClientMetricsStoreV2(),
            strategyStore: new FakeStrategiesStore(),
            featureToggleStore: new FakeFeatureToggleStore(),
            clientApplicationsStore: { bulkUpsert: appStoreSpy } as any,
            clientInstanceStore: { bulkUpsert: instanceStoreSpy } as any,
            eventStore: new FakeEventStore(),
            applicationFlagsReadModel: new FakeApplicationFlagsReadModel(),
            applicationConnectionsReadModel:
                new FakeApplicationConnectionsReadModel(),
        },
        config,
        new FakePrivateProjectChecker(),
    );

    await clientMetrics.registerInstance(
        { appName: '', instanceId: 'invalid-instance' },
        '127.0.0.1',
        'default',
    );
    await clientMetrics.registerInstance(
        { appName: 'valid-app', instanceId: 'valid-instance' },
        '127.0.0.1',
        'default',
    );

    await clientMetrics.bulkAdd();

    expect(appStoreSpy).toHaveBeenCalledWith([
        expect.objectContaining({ appName: 'valid-app' }),
    ]);
    expect(instanceStoreSpy).toHaveBeenCalledWith([
        expect.objectContaining({ appName: 'valid-app' }),
    ]);
});

test('a batch containing only registrations without app names does not call stores', async () => {
    const appStoreSpy = vi.fn();
    const instanceStoreSpy = vi.fn();
    const clientMetrics = new ClientInstanceService(
        {
            clientMetricsStoreV2: new FakeClientMetricsStoreV2(),
            strategyStore: new FakeStrategiesStore(),
            featureToggleStore: new FakeFeatureToggleStore(),
            clientApplicationsStore: { bulkUpsert: appStoreSpy } as any,
            clientInstanceStore: { bulkUpsert: instanceStoreSpy } as any,
            eventStore: new FakeEventStore(),
            applicationFlagsReadModel: new FakeApplicationFlagsReadModel(),
            applicationConnectionsReadModel:
                new FakeApplicationConnectionsReadModel(),
        },
        config,
        new FakePrivateProjectChecker(),
    );

    await clientMetrics.registerInstance(
        { appName: '', instanceId: 'invalid-instance' },
        '127.0.0.1',
        'default',
    );

    await clientMetrics.bulkAdd();

    expect(appStoreSpy).not.toHaveBeenCalled();
    expect(instanceStoreSpy).not.toHaveBeenCalled();
});

test('filter out private projects from overview', async () => {
    const clientApplicationsStore = {
        async getApplicationOverview(
            _appName: string,
        ): Promise<IApplicationOverview> {
            return {
                environments: [
                    {
                        name: 'development',
                        instanceCount: 1,
                        sdks: ['unleash-client-node:3.5.1'],
                        backendSdks: ['unleash-client-node:3.5.1'],
                        frontendSdks: [],
                        lastSeen: new Date(),
                        issues: {
                            missingFeatures: [],
                            outdatedSdks: [],
                        },
                    },
                ],
                projects: ['privateProject', 'publicProject'],
                issues: {
                    missingStrategies: [],
                },
                featureCount: 0,
            };
        },
    } as IClientApplicationsStore;
    const privateProjectsChecker = {
        async filterUserAccessibleProjects(
            _userId: number,
            projects: string[],
        ): Promise<string[]> {
            return projects.filter((project) => !project.includes('private'));
        },
    } as FakePrivateProjectChecker;
    const clientInstanceService = new ClientInstanceService(
        { clientApplicationsStore } as any,
        config,
        privateProjectsChecker,
    );

    const overview = await clientInstanceService.getApplicationOverview(
        'appName',
        123,
    );

    expect(overview).toMatchObject({
        environments: [
            {
                name: 'development',
                instanceCount: 1,
                sdks: ['unleash-client-node:3.5.1'],
                issues: {
                    missingFeatures: [],
                    outdatedSdks: ['unleash-client-node:3.5.1'],
                },
            },
        ],
        projects: ['publicProject'],
        issues: {
            missingStrategies: [],
        },
        featureCount: 0,
    });
});

test('`registerInstance` sets `instanceId` to `default` if it is not provided', async () => {
    const instanceService = new ClientInstanceService(
        {} as any,
        config,
        {} as any,
    );
    const environment = '';

    await instanceService.registerInstance(
        {
            appName: 'appName',
        },
        '::1',
        environment,
    );

    expect(instanceService.seenClients.appName_default).toMatchObject({
        appName: 'appName',
        instanceId: 'default',
    });
});

describe('upserting into `seenClients`', () => {
    test('registerInstance merges its data', async () => {
        const instanceService = new ClientInstanceService(
            {} as any,
            config,
            {} as any,
        );

        const client = {
            appName: 'appName',
            instanceId: 'instanceId',
        };

        const key = instanceService.clientKey(client);

        instanceService.seenClients = {
            [key]: { ...client, sdkVersion: 'my-sdk' },
        };

        const environment = 'blue';

        await instanceService.registerInstance(
            {
                ...client,
            },
            '::1',
            environment,
        );

        expect(instanceService.seenClients[key]).toMatchObject({
            appName: 'appName',
            instanceId: 'instanceId',
            environment: environment,
            sdkVersion: 'my-sdk',
        });
    });
    test('registerBackendClient merges its data', async () => {
        const instanceService = new ClientInstanceService(
            {} as any,
            config,
            {} as any,
        );

        const client = {
            appName: 'appName',
            instanceId: 'instanceId',
        };

        const key = instanceService.clientKey(client);

        instanceService.seenClients = {
            [key]: {
                ...client,
                sdkVersion: 'previously-seen-sdk',
                environment: 'blue',
            },
        };

        await instanceService.registerBackendClient(
            {
                ...client,
                started: new Date(),
                interval: 5,
            },
            '::1',
            'not-merged',
        );

        expect(instanceService.seenClients[key]).toMatchObject({
            appName: 'appName',
            instanceId: 'instanceId',
            environment: 'blue',
            sdkVersion: 'previously-seen-sdk',
        });
    });
    test('registerFrontendClient merges its data', async () => {
        const instanceService = new ClientInstanceService(
            {} as any,
            config,
            {} as any,
        );

        const client = {
            appName: 'appName',
            instanceId: 'instanceId',
        };

        const key = instanceService.clientKey(client);

        instanceService.seenClients = {
            [key]: { ...client, metricsCount: 10 },
        };

        instanceService.registerFrontendClient({
            ...client,
            sdkVersion: 'my-sdk',
            sdkType: 'frontend',
            environment: 'black',
        });

        expect(instanceService.seenClients[key]).toMatchObject({
            appName: 'appName',
            instanceId: 'instanceId',
            sdkVersion: 'my-sdk',
            sdkType: 'frontend',
            environment: 'black',
            metricsCount: 10,
        });
    });

    test('registerFrontendClient emits an sdk heartbeat with flavor metadata when the flag is enabled', () => {
        const eventStore = new FakeEventStore();
        const emitSpy = vi.spyOn(eventStore, 'emit');
        const flavorConfig = createTestConfig({
            experimental: { flags: { recordSdkFlavorMetrics: true } },
        });
        const instanceService = new ClientInstanceService(
            { eventStore } as any,
            flavorConfig,
            {} as any,
        );

        instanceService.registerFrontendClient({
            appName: 'appName',
            instanceId: 'instanceId',
            sdkVersion: 'unleash-ios-sdk:2.5.0',
            sdkType: 'frontend',
            environment: 'development',
            sdkFlavor: 'unleash-openfeature-swift-provider',
            sdkFlavorVersion: '1.2.3',
        });

        expect(emitSpy).toHaveBeenCalledWith(CLIENT_REGISTER, {
            sdkName: 'unleash-ios-sdk',
            sdkVersion: '2.5.0',
            metadata: {
                sdkFlavor: 'unleash-openfeature-swift-provider',
                sdkFlavorVersion: '1.2.3',
            },
        });
    });

    test('registerFrontendClient does not emit a heartbeat when the flag is disabled', () => {
        const eventStore = new FakeEventStore();
        const emitSpy = vi.spyOn(eventStore, 'emit');
        const instanceService = new ClientInstanceService(
            { eventStore } as any,
            config, // default config: recordSdkFlavorMetrics is off
            {} as any,
        );

        instanceService.registerFrontendClient({
            appName: 'appName',
            instanceId: 'instanceId',
            sdkVersion: 'unleash-ios-sdk:2.5.0',
            sdkType: 'frontend',
            environment: 'development',
            sdkFlavor: 'unleash-openfeature-swift-provider',
            sdkFlavorVersion: '1.2.3',
        });

        expect(emitSpy).not.toHaveBeenCalledWith(
            CLIENT_REGISTER,
            expect.anything(),
        );
    });

    test('registerBackendClient still emits its version heartbeat but strips flavor when the flag is disabled', async () => {
        const eventStore = new FakeEventStore();
        const emitSpy = vi.spyOn(eventStore, 'emit');
        const instanceService = new ClientInstanceService(
            { eventStore } as any,
            config, // default config: recordSdkFlavorMetrics is off
            {} as any,
        );

        await instanceService.registerBackendClient(
            {
                appName: 'appName',
                instanceId: 'instanceId',
                sdkVersion: 'unleash-client-node:6.7.0',
                sdkFlavor: 'unleash-openfeature-node-provider',
                sdkFlavorVersion: '1.0.1',
                strategies: ['default'],
                started: new Date(),
                interval: 10000,
            } as any,
            '127.0.0.1',
            'development',
        );

        // Backend always emits the version heartbeat (existing behaviour); only
        // the flavour fields are gated off.
        expect(emitSpy).toHaveBeenCalledWith(
            CLIENT_REGISTER,
            expect.objectContaining({
                sdkName: 'unleash-client-node',
                sdkVersion: '6.7.0',
                metadata: expect.objectContaining({
                    sdkFlavor: undefined,
                    sdkFlavorVersion: undefined,
                }),
            }),
        );
    });

    test('registerBackendClient includes flavor in the heartbeat when the flag is enabled', async () => {
        const eventStore = new FakeEventStore();
        const emitSpy = vi.spyOn(eventStore, 'emit');
        const flavorConfig = createTestConfig({
            experimental: { flags: { recordSdkFlavorMetrics: true } },
        });
        const instanceService = new ClientInstanceService(
            { eventStore } as any,
            flavorConfig,
            {} as any,
        );

        await instanceService.registerBackendClient(
            {
                appName: 'appName',
                instanceId: 'instanceId',
                sdkVersion: 'unleash-client-node:6.7.0',
                sdkFlavor: 'unleash-openfeature-node-provider',
                sdkFlavorVersion: '1.0.1',
                strategies: ['default'],
                started: new Date(),
                interval: 10000,
            } as any,
            '127.0.0.1',
            'development',
        );

        expect(emitSpy).toHaveBeenCalledWith(
            CLIENT_REGISTER,
            expect.objectContaining({
                sdkName: 'unleash-client-node',
                sdkVersion: '6.7.0',
                metadata: expect.objectContaining({
                    sdkFlavor: 'unleash-openfeature-node-provider',
                    sdkFlavorVersion: '1.0.1',
                }),
            }),
        );
    });
});

test('lists the flags of an application from the projects the user can access', async () => {
    const access: ProjectAccess = { mode: 'limited', projects: ['dx'] };
    const askedFor: ProjectAccess[] = [];
    const service = new ClientInstanceService(
        {
            ...createStores(),
            applicationFlagsReadModel: {
                getApplicationFlags: async (_appName, accessibleProjects) => {
                    askedFor.push(accessibleProjects);
                    return { flags: [], total: 0 };
                },
            },
        },
        config,
        new FakePrivateProjectChecker(access),
    );

    await service.getApplicationFlags('web', 1, {
        sortOrder: 'asc',
        limit: 25,
        offset: 0,
    });

    expect(askedFor).toEqual([access]);
});

const anyUserId = 1;

const createFlag = (
    stores: IUnleashStores,
    project: string,
    flag: { name: string; archived?: boolean },
) =>
    stores.featureToggleStore.create(project, {
        ...flag,
        createdByUserId: anyUserId,
    });

const reportSeenFlags = (
    stores: IUnleashStores,
    appName: string,
    featureNames: string[],
) =>
    stores.clientMetricsStoreV2.batchInsertMetrics(
        featureNames.map((featureName) => ({
            appName,
            featureName,
            environment: 'development',
            timestamp: new Date(),
            yes: 1,
            no: 0,
        })),
    );

test('omits seen flags from projects the user cannot access', async () => {
    const stores = createStores();
    await stores.clientApplicationsStore.upsert({ appName: 'web' });
    await createFlag(stores, 'dx', { name: 'dx-flag' });
    await createFlag(stores, 'private', { name: 'private-flag' });
    await createFlag(stores, 'private', {
        name: 'archived-private-flag',
        archived: true,
    });
    await reportSeenFlags(stores, 'web', [
        'dx-flag',
        'private-flag',
        'archived-private-flag',
        'deleted-flag',
    ]);
    const service = new ClientInstanceService(
        stores,
        config,
        new FakePrivateProjectChecker({ mode: 'limited', projects: ['dx'] }),
    );

    const application = await service.getApplication('web', anyUserId);

    expect(application.seenToggles).toMatchObject([
        { name: 'dx-flag', project: 'dx' },
    ]);
});

test('lists deleted seen flags as not found for users with access to all projects', async () => {
    const stores = createStores();
    await stores.clientApplicationsStore.upsert({ appName: 'web' });
    await reportSeenFlags(stores, 'web', ['deleted-flag']);
    const service = new ClientInstanceService(
        stores,
        config,
        new FakePrivateProjectChecker(),
    );

    const application = await service.getApplication('web', anyUserId);

    expect(application.seenToggles).toEqual([
        { name: 'deleted-flag', notFound: true },
    ]);
});
