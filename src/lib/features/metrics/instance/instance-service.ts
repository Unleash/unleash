import type EventEmitter from 'events';
import { APPLICATION_CREATED, CLIENT_REGISTER } from '../../../events/index.js';
import type { IApplication, IApplicationOverview } from './models.js';
import type { IUnleashStores } from '../../../types/stores.js';
import type { IUnleashConfig } from '../../../types/option.js';
import type { IEventStore } from '../../../types/stores/event-store.js';
import type {
    IClientApplication,
    IClientApplications,
    IClientApplicationsSearchParams,
    IClientApplicationsStore,
} from '../../../types/stores/client-applications-store.js';
import type { IFeatureToggleStore } from '../../feature-toggle/types/feature-toggle-store-type.js';
import type { IStrategyStore } from '../../../types/stores/strategy-store.js';
import type { IClientInstanceStore } from '../../../types/stores/client-instance-store.js';
import type {
    IClientApp,
    IFrontendClientApp,
    ISdkHeartbeat,
} from '../../../types/model.js';
import { clientRegisterSchema } from '../shared/schema.js';

import type { IClientMetricsStoreV2 } from '../client-metrics/client-metrics-store-v2-type.js';
import type {
    ApplicationFlag,
    ApplicationFlagsQuery,
    IApplicationFlagsReadModel,
} from './application-flags-read-model.type.js';
import type { IApplicationConnectionsReadModel } from './application-connections-read-model.type.js';
import type { IPrivateProjectChecker } from '../../private-project/privateProjectCheckerType.js';
import type { ProjectAccess } from '../../private-project/privateProjectStore.js';
import {
    type ApplicationCreatedEvent,
    type IFlagResolver,
    SYSTEM_USER,
} from '../../../types/index.js';
import { ALL_PROJECTS, parseStrictSemVer } from '../../../util/index.js';
import type { Logger } from '../../../logger.js';
import { findOutdatedSDKs, isOutdatedSdk } from './findOutdatedSdks.js';
import type { OutdatedSdksSchema } from '../../../openapi/spec/outdated-sdks-schema.js';
import { CLIENT_REGISTERED } from '../../../metric-events.js';
import { BadDataError, NotFoundError } from '../../../error/index.js';
import { isValidApplicationName } from '../../../util/application-name.js';
import type { ClientMetricsSchema, PartialSome } from '../../../server-impl.js';

export default class ClientInstanceService {
    apps = {};

    logger: Logger;

    seenClients: Record<string, IClientApp> = Object.create(null);

    private clientMetricsStoreV2: IClientMetricsStoreV2;

    private strategyStore: IStrategyStore;

    private featureToggleStore: IFeatureToggleStore;

    private clientApplicationsStore: IClientApplicationsStore;

    private clientInstanceStore: IClientInstanceStore;

    private eventStore: IEventStore;

    private applicationFlagsReadModel: IApplicationFlagsReadModel;

    private applicationConnectionsReadModel: IApplicationConnectionsReadModel;

    private privateProjectChecker: IPrivateProjectChecker;

    private flagResolver: IFlagResolver;

    private eventBus: EventEmitter;

    constructor(
        {
            clientMetricsStoreV2,
            strategyStore,
            featureToggleStore,
            clientInstanceStore,
            clientApplicationsStore,
            eventStore,
            applicationFlagsReadModel,
            applicationConnectionsReadModel,
        }: Pick<
            IUnleashStores,
            | 'clientMetricsStoreV2'
            | 'strategyStore'
            | 'featureToggleStore'
            | 'clientApplicationsStore'
            | 'clientInstanceStore'
            | 'eventStore'
            | 'applicationFlagsReadModel'
            | 'applicationConnectionsReadModel'
        >,
        {
            getLogger,
            flagResolver,
            eventBus,
        }: Pick<IUnleashConfig, 'getLogger' | 'flagResolver' | 'eventBus'>,
        privateProjectChecker: IPrivateProjectChecker,
    ) {
        this.clientMetricsStoreV2 = clientMetricsStoreV2;
        this.strategyStore = strategyStore;
        this.featureToggleStore = featureToggleStore;
        this.clientApplicationsStore = clientApplicationsStore;
        this.clientInstanceStore = clientInstanceStore;
        this.eventStore = eventStore;
        this.applicationFlagsReadModel = applicationFlagsReadModel;
        this.applicationConnectionsReadModel = applicationConnectionsReadModel;
        this.eventBus = eventBus;
        this.privateProjectChecker = privateProjectChecker;
        this.flagResolver = flagResolver;
        this.logger = getLogger(
            '/services/client-metrics/client-instance-service.ts',
        );
    }

    private updateSeenClient = (data: IClientApp): boolean => {
        if (!isValidApplicationName(data.appName)) {
            return false;
        }
        const invalidField = Object.entries(data).find(
            ([, value]) => typeof value === 'string' && value.includes('\0'),
        )?.[0];
        const fieldWithNul =
            invalidField ??
            (data.projects?.some((project) => project.includes('\0'))
                ? 'projects'
                : undefined);
        if (fieldWithNul) {
            this.logger.info(
                'Skipping client registration containing a NUL character',
                { field: fieldWithNul },
            );
            return false;
        }

        const current = this.seenClients[this.clientKey(data)];
        this.seenClients[this.clientKey(data)] = {
            ...current,
            ...data,
        };
        return true;
    };

    public async registerInstance(
        data: Pick<ClientMetricsSchema, 'appName' | 'instanceId'>,
        clientIp: string,
        environment: string,
    ): Promise<void> {
        this.updateSeenClient({
            appName: data.appName,
            instanceId: data.instanceId ?? 'default',
            environment,
            clientIp: clientIp,
        });
    }

    public registerFrontendClient(data: IFrontendClientApp): void {
        data.createdBy = SYSTEM_USER.username!;

        if (!this.updateSeenClient(data)) {
            return;
        }

        // feed client_sdk_versions for frontend SDKs
        const recordSdkFlavorMetrics = this.flagResolver.isEnabled(
            'recordSdkFlavorMetrics',
        );

        if (recordSdkFlavorMetrics && data.sdkVersion?.indexOf(':') > -1) {
            const [sdkName, sdkVersion] = data.sdkVersion.split(':');

            // gate the whole frontend heartbeat (backend gates only the flavor fields and always emits)
            const heartbeatEvent: ISdkHeartbeat = {
                sdkName,
                sdkVersion,
                metadata: {
                    sdkFlavor: data.sdkFlavor,
                    sdkFlavorVersion: data.sdkFlavorVersion,
                },
            };
            this.eventStore.emit(CLIENT_REGISTER, heartbeatEvent);
        }
    }

    public async registerBackendClient(
        data: PartialSome<IClientApp, 'instanceId'>,
        clientIp: string,
        environment: string,
    ): Promise<void> {
        if (!isValidApplicationName(data.appName)) {
            return;
        }
        const value = await clientRegisterSchema.validateAsync(data);
        value.clientIp = clientIp;
        value.createdBy = SYSTEM_USER.username!;
        value.sdkType = 'backend';

        const existing = this.seenClients[this.clientKey(value)];
        value.environment = existing?.environment ?? environment; // existing or from the authenticated API token

        if (!this.updateSeenClient(value)) {
            return;
        }
        this.eventBus.emit(CLIENT_REGISTERED, value);

        if (value.sdkVersion && value.sdkVersion.indexOf(':') > -1) {
            const [sdkName, sdkVersion] = value.sdkVersion.split(':');
            const recordSdkFlavorMetrics = this.flagResolver.isEnabled(
                'recordSdkFlavorMetrics',
            );
            const heartbeatEvent: ISdkHeartbeat = {
                sdkName,
                sdkVersion,
                metadata: {
                    platformName: data.platformName,
                    platformVersion: data.platformVersion,
                    yggdrasilVersion: data.yggdrasilVersion,
                    specVersion: data.specVersion,
                    sdkFlavor: recordSdkFlavorMetrics
                        ? data.sdkFlavor
                        : undefined,
                    sdkFlavorVersion: recordSdkFlavorMetrics
                        ? data.sdkFlavorVersion
                        : undefined,
                },
            };

            this.eventStore.emit(CLIENT_REGISTER, heartbeatEvent);
        }
    }

    async announceUnannounced(): Promise<void> {
        if (this.clientApplicationsStore) {
            const appsToAnnounce =
                await this.clientApplicationsStore.setUnannouncedToAnnounced();
            if (appsToAnnounce.length > 0) {
                const events: ApplicationCreatedEvent[] = appsToAnnounce.map(
                    (app) => ({
                        type: APPLICATION_CREATED,
                        createdBy: app.createdBy || SYSTEM_USER.username!,
                        data: app,
                        createdByUserId: app.createdByUserId || SYSTEM_USER.id,
                        ip: '', // TODO: fix this, how do we get the ip from the client? This comes from a row in the DB
                    }),
                );
                await this.eventStore.batchStore(events);
            }
        }
    }

    clientKey(client: IClientApp): string {
        return `${client.appName}_${client.instanceId}`;
    }

    async bulkAdd(): Promise<void> {
        if (
            this &&
            this.seenClients &&
            this.clientApplicationsStore &&
            this.clientInstanceStore
        ) {
            const pendingClients = this.seenClients;
            this.seenClients = Object.create(null);
            const uniqueRegistrations = Object.values(pendingClients).filter(
                (client) => Boolean(client.appName),
            );
            const uniqueApps: Partial<IClientApplication>[] = Object.values(
                uniqueRegistrations.reduce((soFar, reg) => {
                    let existingProjects = [];
                    if (soFar[`${reg.appName} ${reg.environment}`]) {
                        existingProjects =
                            soFar[`${reg.appName} ${reg.environment}`]
                                .projects || [];
                    }
                    soFar[`${reg.appName} ${reg.environment}`] = {
                        ...reg,
                        projects: [
                            ...existingProjects,
                            ...(reg.projects || []),
                        ],
                    };
                    return soFar;
                }, Object.create<Record<string, any>>(null)),
            );
            try {
                if (uniqueRegistrations.length > 0) {
                    await this.clientApplicationsStore.bulkUpsert(uniqueApps);
                    await this.clientInstanceStore.bulkUpsert(
                        uniqueRegistrations,
                    );
                }
            } catch (err) {
                // restore on error
                for (const [key, client] of Object.entries(pendingClients)) {
                    this.seenClients[key] = {
                        ...client,
                        ...this.seenClients[key],
                    };
                }
                this.logger.warn('Failed to register clients', err);
            }
        }
    }

    async getApplications(
        query: IClientApplicationsSearchParams,
        userId: number,
    ): Promise<IClientApplications> {
        const applications = await this.withConnectedEnvironments(
            await this.clientApplicationsStore.getApplications({
                ...query,
                sortBy: query.sortBy || 'appName',
            }),
        );
        const accessibleProjects =
            await this.privateProjectChecker.getUserAccessibleProjects(userId);
        if (accessibleProjects.mode === 'all') {
            return applications;
        } else {
            return {
                applications: applications.applications.map((application) => {
                    return {
                        ...application,
                        usage: application.usage?.filter(
                            (usageItem) =>
                                usageItem.project === ALL_PROJECTS ||
                                accessibleProjects.projects.includes(
                                    usageItem.project,
                                ),
                        ),
                    };
                }),
                total: applications.total,
            };
        }
    }

    private async withConnectedEnvironments(
        result: IClientApplications,
    ): Promise<IClientApplications> {
        if (!this.flagResolver.isEnabled('applicationOverview')) {
            return result;
        }
        const connected =
            await this.applicationConnectionsReadModel.getConnectedEnvironments(
                result.applications.map(({ appName }) => appName),
            );

        return {
            ...result,
            applications: result.applications.map((application) => ({
                ...application,
                connectedEnvironments: connected.get(application.appName) ?? [],
            })),
        };
    }

    async getApplication(
        appName: string,
        userId: number,
    ): Promise<IApplication> {
        const [
            seenToggleNames,
            application,
            instances,
            strategies,
            accessibleProjects,
        ] = await Promise.all([
            this.clientMetricsStoreV2.getSeenTogglesForApp(appName),
            this.clientApplicationsStore.get(appName),
            this.clientInstanceStore.getByAppName(appName),
            this.strategyStore.getAll(),
            this.privateProjectChecker.getUserAccessibleProjects(userId),
        ]);
        if (application === undefined) {
            throw new NotFoundError(
                `Could not find application with appName ${appName}`,
            );
        }
        const seenToggles = await this.visibleSeenToggles(
            seenToggleNames,
            accessibleProjects,
        );
        return {
            appName: application.appName,
            createdAt: application.createdAt,
            description: application.description,
            url: application.url,
            color: application.color,
            icon: application.icon,
            strategies: application.strategies.map((name) => {
                const found = strategies.find((f) => f.name === name);
                return found || { name, notFound: true };
            }),
            instances,
            seenToggles,
            links: {
                self: `/api/applications/${encodeURIComponent(application.appName)}`,
            },
        };
    }

    private async visibleSeenToggles(
        seenToggleNames: string[],
        accessibleProjects: ProjectAccess,
    ) {
        const features =
            await this.featureToggleStore.getAllByNames(seenToggleNames);

        if (accessibleProjects.mode === 'limited') {
            return features.filter((f) =>
                accessibleProjects.projects.includes(f.project),
            );
        }
        accessibleProjects.mode satisfies 'all';
        return seenToggleNames.map((name) => {
            const found = features.find((f) => f.name === name);
            return found || { name, notFound: true };
        });
    }

    // flags in projects the user cannot access are left out
    async getApplicationFlags(
        appName: string,
        userId: number,
        query: ApplicationFlagsQuery,
    ): Promise<{ flags: ApplicationFlag[]; total: number }> {
        return this.applicationFlagsReadModel.getApplicationFlags(
            appName,
            await this.privateProjectChecker.getUserAccessibleProjects(userId),
            query,
        );
    }

    async getApplicationOverview(
        appName: string,
        userId: number,
    ): Promise<IApplicationOverview> {
        const result =
            await this.clientApplicationsStore.getApplicationOverview(appName);
        const accessibleProjects =
            await this.privateProjectChecker.filterUserAccessibleProjects(
                userId,
                result.projects,
            );
        result.projects = accessibleProjects;
        result.environments.forEach((environment) => {
            environment.issues.outdatedSdks = findOutdatedSDKs(
                environment.sdks,
            );
        });
        return result;
    }

    async getRecentApplicationEnvironmentInstances(
        appName: string,
        environment: string,
    ) {
        const instances =
            await this.clientInstanceStore.getRecentByAppNameAndEnvironment(
                appName,
                environment,
            );

        return instances.map((instance) => ({
            instanceId: instance.instanceId,
            clientIp: instance.clientIp,
            sdkVersion: instance.sdkVersion,
            lastSeen: instance.lastSeen,
        }));
    }

    async deleteApplication(appName: string): Promise<void> {
        await this.clientApplicationsStore.delete(appName);
        await this.clientInstanceStore.deleteForApplication(appName);
    }

    async createApplication(input: IApplication): Promise<void> {
        if (!isValidApplicationName(input.appName)) {
            throw new BadDataError('Invalid application name');
        }
        await this.clientApplicationsStore.upsert(input);
    }

    async removeOldInstances(): Promise<void> {
        return this.clientInstanceStore.removeOldInstances();
    }

    async removeInactiveApplications(): Promise<number> {
        return this.clientApplicationsStore.removeInactiveApplications();
    }

    async getOutdatedSdks(): Promise<OutdatedSdksSchema['sdks']> {
        const sdkApps = await this.clientInstanceStore.groupApplicationsBySdk();

        return sdkApps.filter((sdkApp) => isOutdatedSdk(sdkApp.sdkVersion));
    }

    async getOutdatedSdksByProject(
        projectId: string,
    ): Promise<OutdatedSdksSchema['sdks']> {
        const sdkApps =
            await this.clientInstanceStore.groupApplicationsBySdkAndProject(
                projectId,
            );

        return sdkApps.filter((sdkApp) => isOutdatedSdk(sdkApp.sdkVersion));
    }

    async usesSdkOlderThan(
        sdkName: string,
        sdkVersion: string,
    ): Promise<boolean> {
        const semver = parseStrictSemVer(sdkVersion);
        const instancesOfSdk =
            await this.clientInstanceStore.getBySdkName(sdkName);
        return instancesOfSdk.some((instance) => {
            if (instance.sdkVersion) {
                const [_sdkName, sdkVersion] = instance.sdkVersion.split(':');
                const instanceUsedSemver = parseStrictSemVer(sdkVersion);
                return (
                    instanceUsedSemver !== null &&
                    semver !== null &&
                    instanceUsedSemver < semver
                );
            }
            return false;
        });
    }
}
