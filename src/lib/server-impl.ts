import stoppable, { type StoppableServer } from 'stoppable';
import { randomBytes } from 'node:crypto';
import { promisify } from 'util';
import version from './util/version.js';
import { migrateDb, requiresMigration, resetDb } from '../migrator.js';
import getApp from './app.js';
import type MetricsMonitor from './metrics.js';
import { createMetricsMonitor } from './metrics.js';
import { createStores } from './db/index.js';
import { createConfig } from './create-config.js';
import registerGracefulShutdown from './util/graceful-shutdown.js';
import { createDb } from './db/db-pool.js';
import sessionDb from './middleware/session-db.js';
import { ApiTokenType } from './types/index.js'; // Not really a type. It's an enum so we need the value
// Types
import type {
    Db,
    IImportTogglesStore,
    IUnleash,
    IUnleashConfig,
    IUnleashOptions,
    IUnleashStores,
} from './types/index.js';
import {
    createServices,
    type IUnleashServices,
    type PatService,
} from './services/index.js';
import { withDbLock } from './util/db-lock.js';
import { scheduleServices } from './features/scheduler/schedule-services.js';
import { compareAndLogPostgresVersion } from './util/postgres-version-checker.js';
import {
    createKnexTransactionStarter,
    type TransactionCreator,
    type UnleashTransaction,
    withFakeTransactional,
    type WithRollbackTransaction,
    withRollbackTransaction,
    type WithTransactional,
    withTransactional,
} from './db/transaction.js';
import Controller from './routes/controller.js';
import { createClientFeatureToggleDelta } from './features/client-feature-toggles/delta/createClientFeatureToggleDelta.js';
import { CRUDStore } from './db/crud/crud-store.js';
import type { CrudStoreConfig } from './db/crud/crud-store.js';
import { type Logger, LogLevel, type LogProvider } from './logger.js';
import { ImportTogglesStore } from './features/export-import-toggles/import-toggles-store.js';
import Addon from './addons/addon.js';
import { ALL_PROJECTS, CUSTOM_ROOT_ROLE_TYPE } from './util/index.js';
import {
    auditEventFields,
    extractAuditInfoFromUser,
    getVariantValue,
    isDefined,
    parseEnvVarBoolean,
    parseEnvVarNumber,
    randomId,
} from './util/index.js';
import type {
    IRole,
    IRoleWithPermissions,
    IRoleWithProject,
    IUserPermission,
} from './types/stores/access-store.js';
import { createTestConfig } from '../test/config/test-config.js';
import NoAuthUser from './types/no-auth-user.js';
import { ALL, isAllProjects } from './types/models/api-token.js';
import type { Store } from './types/stores/store.js';
import { defaultFromRow, defaultToRow } from './db/crud/default-mappings.js';
import type {
    ICreateUser,
    IUserLookup,
    IUserUpdateFields,
} from './types/stores/user-store.js';
import type {
    ICreateUserWithRole,
    IUpdateUser,
} from './services/user-service.js';
import type { FromQueryParams } from './openapi/util/from-query-params.js';
import type { ISegmentService } from './features/segment/segment-service-interface.js';
import type { IAccessReadModel } from './features/access/access-read-model-type.js';
import type { IStatMonthlyTrafficUsage } from './features/traffic-data-usage/traffic-data-usage-store-type.js';
import type { Row } from './db/crud/row-type.js';
import { querySchema } from './schema/feature-schema.js';
import {
    type BasePaginationParameters,
    basePaginationParameters,
} from './openapi/spec/base-pagination-parameters.js';
import type { AccessReadModel } from './features/access/access-read-model.js';
import { flattenPayload } from './util/flattenPayload.js';
import { applyPatch } from './util/apply-patch.js';
import type { Constraint } from 'unleash-client/lib/strategy/strategy.js';
import {
    type ClientFeatureToggleDelta,
    type DeltaEvent,
    type EnvironmentVisibleRevisionState,
    UPDATE_DELTA,
} from './features/client-feature-toggles/delta/client-feature-toggle-delta.js';
import {
    getReferencedSegmentIds,
    getVisibleRevision,
} from './features/client-feature-toggles/delta/visible-revision.js';
import type { IQueryParam } from './features/feature-toggle/types/feature-toggle-strategies-store-type.js';
import {
    applyGenericQueryParams,
    normalizeQueryParams,
    parseSearchOperatorValue,
} from './features/feature-search/search-utils.js';
import {
    createAccessService,
    createChangeRequestAccessReadModel,
    createContextService,
    createEnvironmentService,
    createEventsService,
    createPatService,
    createUserService,
    createFakeInstanceStatsService,
    createFakeProjectService,
    createFeatureToggleService,
    createReleasePlanMilestoneStrategyService,
    createInstanceStatsService,
    createProjectService,
    createTagTypeService,
    createExportImportTogglesService,
    DB_TIME,
    IMPACT_METRICS_QUERY_TIME,
    findParam,
    conditionalMiddleware,
    requireFeatureEnabled,
    createPlaygroundService,
    createSegmentService,
    createSettingService,
    createFakeEventsService,
    createFakeFeatureToggleService,
    createFakeNamingService,
    createFakeSegmentService,
    createFakeSettingService,
    createDependentFeaturesService,
    createFakeDependentFeaturesService,
    createFakeAccessService,
    corsOriginMiddleware,
    auditAccessMiddleware,
    impactRegister,
    EXTERNAL_SOURCE_SETTING_KEY,
    type ExternalImpactMetricsSource,
} from './internals.js';
import SessionStore from './db/session-store.js';
import { createRateLimitMiddleware } from './middleware/rate-limit-middleware.js';
import metricsHelper from './util/metrics-helper.js';
import type { ReleasePlanMilestoneStrategyWriteModel } from './features/release-plans/release-plan-milestone-strategy-store.js';
import type { ReleasePlanMilestoneStrategyService } from './features/release-plans/release-plan-milestone-strategy-service.js';
import type { IChangeRequestAccessReadModel } from './features/change-request-access-service/change-request-access-read-model.js';
import { EventStore } from './db/event-store.js';
import RoleStore from './db/role-store.js';
import { AccessStore } from './db/access-store.js';
import {
    addAjvSchema,
    type ISchemaValidationErrors,
    validateSchema,
} from './openapi/validate.js';
import type {
    Counter,
    Gauge,
    Histogram,
    Summary,
} from './util/metrics/index.js';
import {
    createCounter,
    createGauge,
    createSummary,
    createHistogram,
} from './util/metrics/index.js';
import FakeEventStore from '../test/fixtures/fake-event-store.js';
import { FakeAccountStore } from '../test/fixtures/fake-account-store.js';
import FakePatStore from './features/pat/fake-pat-store.js';
import type { Subscriber } from './features/user-subscriptions/user-subscriptions-read-model-type.js';
import { UserSubscriptionsReadModel } from './features/user-subscriptions/user-subscriptions-read-model.js';
import { AccountStore } from './db/account-store.js';
import { FakeUserSubscriptionsReadModel } from './features/user-subscriptions/fake-user-subscriptions-read-model.js';
import type { IPrivateProjectChecker } from './features/private-project/privateProjectCheckerType.js';
import type { ProjectAccess } from './features/private-project/privateProjectStore.js';
import { FakePrivateProjectChecker } from './features/private-project/fakePrivateProjectChecker.js';
import {
    createFakeProjectReadModel,
    createProjectReadModel,
} from './features/project/createProjectReadModel.js';
import {
    createFakePrivateProjectChecker,
    createPrivateProjectChecker,
} from './features/private-project/createPrivateProjectChecker.js';
import type { ProductivityReportMetrics } from './features/productivity-report/productivity-report-view-model.js';
import type { IProjectStats } from './features/project/project-service.js';
import type { IImportService } from './features/export-import-toggles/export-import-service.js';
import type { IContextFieldDto } from './features/context/context-field-store-type.js';
import { SegmentReadModel } from './features/segment/segment-read-model.js';
import { SegmentAccessValidator } from './features/segment/segment-access-validator.js';
import { FakeSegmentReadModel } from './features/segment/fake-segment-read-model.js';
import { FeaturesReadModel } from './features/feature-toggle/features-read-model.js';
import { compilePayloadSchema } from './features/payload-schema/payload-schema-compiler.js';
import { PayloadSchemaStore } from './features/payload-schema/payload-schema-store.js';
import { FakePayloadSchemaStore } from './features/payload-schema/fake-payload-schema-store.js';
import FakeProjectStore from '../test/fixtures/fake-project-store.js';
import { PayloadSchemaReadModel } from './features/payload-schema/payload-schema-read-model.js';
import type { IPayloadSchemaStore } from './features/payload-schema/payload-schema-store-type.js';
import {
    type NonMatchingVariantPayload,
    type VariantJsonPayload,
    VariantPayloadValidator,
} from './features/payload-schema/variant-payload-validator.js';
import { NamingService } from './features/naming/naming-service.js';
import type { IPayloadSchemaReadModel } from './features/payload-schema/payload-schema-read-model-type.js';
import { hasJsonPayload } from './features/feature-toggle/variant-json-payload.js';
import { FakeFeaturesReadModel } from './features/feature-toggle/fakes/fake-features-read-model.js';
import { FakeFeatureStrategiesReadModel } from './features/feature-toggle/fake-feature-strategies-read-model.js';
import { FeatureStrategiesReadModel } from './features/feature-toggle/feature-strategies-read-model.js';
import type { IFeaturesReadModel } from './features/feature-toggle/types/features-read-model-type.js';
import type ExportImportService from './features/export-import-toggles/export-import-service.js';
import { FeatureEnvironmentStore } from './db/feature-environment-store.js';
import StrategyStore from './db/strategy-store.js';
import { ChangeRequestAccessReadModel } from './features/change-request-access-service/sql-change-request-access-read-model.js';
import { ImportPermissionsService } from './features/export-import-toggles/import-permissions-service.js';
import FeatureStrategiesStore from './features/feature-toggle/feature-toggle-strategies-store.js';
import TagStore from './db/tag-store.js';
import FeatureToggleStore from './features/feature-toggle/feature-toggle-store.js';
import FeatureTagStore from './db/feature-tag-store.js';
import ExportImportController from './features/export-import-toggles/export-import-controller.js';
import type { QueryOverride } from './features/client-feature-toggles/client-feature-toggle.controller.js';
import { DELTA_EVENT_TYPES } from './features/client-feature-toggles/delta/client-feature-toggle-delta-types.js';
import type { AdvancedPlaygroundFeatureEvaluationResult } from './features/playground/playground-service.js';
import { advancedPlaygroundViewModel } from './features/playground/playground-view-model.js';
import {
    createAccessReadModel,
    createFakeAccessReadModel,
} from './features/access/createAccessReadModel.js';
import {
    getDefaultStrategy,
    getProjectDefaultStrategy,
} from './features/feature-toggle/default-strategy.js';
import { getDbConfig } from '../test/e2e/helpers/database-config.js';
import { testDbPrefix } from '../test/e2e/helpers/database-init.js';
import {
    createTestDbName,
    dropAbandonedTestDbs,
} from '../test/e2e/helpers/test-db-cleanup.js';
import type { RequestHandler } from 'express';
import { UPDATE_REVISION } from './features/feature-toggle/configuration-revision-service.js';
import type {
    IFeatureUsageInfo,
    IInstanceInfo,
} from './services/version-service.js';
import { defineImpactMetrics } from './features/metrics/impact/define-impact-metrics.js';
import type { IClientInstance } from './types/stores/client-instance-store.js';
import EnvironmentStore from './features/project-environments/environment-store.js';
import ProjectStore from './features/project/project-store.js';
import type { ReleasePlanMilestoneWriteModel } from './features/release-plans/release-plan-milestone.js';
import { FakeChangeRequestAccessReadModel } from './features/change-request-access-service/fake-change-request-access-read-model.js';
import { fakeImpactMetricsResolver } from '../test/fixtures/fake-impact-metrics.js';
import { register as defaultMetricsRegister } from '@prometheus-io/client';

export async function initialServiceSetup(
    {
        authentication,
        edgeClientSecret,
    }: Pick<IUnleashConfig, 'authentication' | 'edgeClientSecret'>,
    {
        userService,
        apiTokenService,
        apiTokenV2Service,
        edgeService,
    }: Pick<
        IUnleashServices,
        'userService' | 'apiTokenService' | 'apiTokenV2Service' | 'edgeService'
    >,
) {
    await userService.initAdminUser(authentication);
    if (authentication.initApiTokens.length > 0) {
        await apiTokenService.initApiTokens(authentication.initApiTokens);
    }
    if (edgeClientSecret && edgeClientSecret.length > 0) {
        await edgeService.saveClient('enterprise-edge', edgeClientSecret);
    }
    await apiTokenV2Service.initialize();
}
export type UnleashFactoryMethods = {
    // Factory methods: useful for testing
    createDb: (config: IUnleashConfig) => Db;
    createStores: (config: IUnleashConfig, db: Db) => IUnleashStores;
    createServices: (
        stores: IUnleashStores,
        config: IUnleashConfig,
        db: Db,
    ) => IUnleashServices;
    createSessionDb: (config: IUnleashConfig, db: Db) => RequestHandler;
    createMetricsMonitor: () => MetricsMonitor;
};

async function waitForFlagResolverReady(
    config: IUnleashConfig,
    logger: Logger,
) {
    logger.info('Waiting for flag resolver to be ready...');
    const start = Date.now();
    await config.flagResolver.ready;
    logger.info(`Flag resolver is ready after ${Date.now() - start}ms`);
}

const resolveServerSecret = async (
    settingStore: Pick<IUnleashStores['settingStore'], 'get' | 'insert'>,
): Promise<string> => {
    const stored = await settingStore.get<string>('unleash.secret');
    if (stored) {
        return stored;
    }
    const secret = randomBytes(20).toString('hex');
    await settingStore.insert('unleash.secret', JSON.stringify(secret));
    return secret;
};

export async function createApp(
    config: IUnleashConfig,
    startApp: boolean,
    fm: UnleashFactoryMethods = {
        createDb,
        createStores,
        createServices,
        createSessionDb: sessionDb,
        createMetricsMonitor,
    },
): Promise<IUnleash> {
    const logger = config.getLogger('server-impl.js');
    await waitForFlagResolverReady(config, logger);

    // Surface unhandled promise rejections to logs so they don't crash the process
    process.on('unhandledRejection', (reason: unknown) => {
        if (reason instanceof Error) {
            logger.error('Unhandled promise rejection detected', reason);
        } else {
            logger.error(
                `Unhandled promise rejection detected: ${String(reason)}`,
            );
        }
    });

    // Database dependencies (stateful)
    const serverVersion = config.enterpriseVersion ?? version;
    const db = fm.createDb(config);
    const stores = fm.createStores(config, db);
    if (!config.server.secret) {
        config.server.secret = await resolveServerSecret(stores.settingStore);
    }
    await compareAndLogPostgresVersion(config, stores.settingStore);
    const services = fm.createServices(stores, config, db);
    await initialServiceSetup(config, services);

    if (!config.disableScheduler) {
        scheduleServices(services, config);
    }

    defineImpactMetrics(config.flagResolver);
    const metricsMonitor = fm.createMetricsMonitor();
    const unleashSession = fm.createSessionDb(config, db);

    const stopUnleash = async (server?: StoppableServer) => {
        logger.info('Shutting down Unleash...');
        if (server) {
            const stopServer = promisify(server.stop);
            await stopServer();
        }
        if (typeof config.shutdownHook === 'function') {
            try {
                await config.shutdownHook();
            } catch (e) {
                logger.error('Failure when executing shutdown hook', e);
            }
        }
        await services.schedulerService.stop();
        services.addonService.destroy();
        await db.destroy();
    };

    const app = await getApp(config, stores, services, unleashSession, db);

    await metricsMonitor.startMonitoring(
        config,
        stores,
        serverVersion,
        config.eventBus,
        services.instanceStatsService,
        services.schedulerService,
        db,
    );
    const unleash: Omit<IUnleash, 'stop'> = {
        stores,
        eventBus: config.eventBus,
        services,
        app,
        config,
        version: serverVersion,
    };

    if (config.import.file) {
        await services.importService.transactional((service) =>
            service.importFromFile(
                config.import.file,
                config.import.project,
                config.import.environment,
            ),
        );
    }

    if (
        config.environmentEnableOverrides &&
        config.environmentEnableOverrides?.length > 0
    ) {
        const environmentEnableOverrides = config.environmentEnableOverrides;
        await services.transactionalEnvironmentService.transactional(
            (service) =>
                service.overrideEnabledProjects(environmentEnableOverrides),
        );
    }

    return new Promise((resolve, reject) => {
        if (startApp) {
            const server = stoppable(
                app.listen(config.listen, () =>
                    logger.info('Unleash has started.', server.address()),
                ),
                config.server.gracefulShutdownTimeout,
            );

            server.keepAliveTimeout = config.server.keepAliveTimeout;
            server.headersTimeout = config.server.headersTimeout;
            server.on('listening', () => {
                resolve({
                    ...unleash,
                    server,
                    stop: () => stopUnleash(server),
                });
            });
            server.on('error', reject);
        } else {
            resolve({ ...unleash, stop: stopUnleash });
        }
    });
}

async function start(
    opts: IUnleashOptions = {},
    fm: UnleashFactoryMethods = {
        createDb,
        createStores,
        createServices,
        createSessionDb: sessionDb,
        createMetricsMonitor,
    },
): Promise<IUnleash> {
    const config = createConfig(opts);
    const logger = config.getLogger('server-impl.js');

    try {
        await waitForFlagResolverReady(config, logger);

        if (config.db.disableMigration) {
            logger.info('DB migration: disabled');
        } else {
            if (await requiresMigration(config)) {
                logger.info('DB migration: start');
                if (config.flagResolver.isEnabled('migrationLock')) {
                    logger.info('Running migration with lock');
                    const lock = withDbLock(config.db, { logger });
                    await lock(migrateDb)(config);
                } else {
                    logger.info('Running migration without lock');
                    await migrateDb(config);
                }

                logger.info('DB migration: end');
            } else {
                logger.info('DB migration: no migration needed');
            }
        }
    } catch (err) {
        logger.error('Failed to migrate db', err);
        throw err;
    }

    const unleash = await createApp(config, true, fm);
    if (config.server.gracefulShutdownEnable) {
        registerGracefulShutdown(unleash, logger);
    }
    return unleash;
}

async function create(
    opts: IUnleashOptions,
    fm: UnleashFactoryMethods = {
        createDb,
        createStores,
        createServices,
        createSessionDb: sessionDb,
        createMetricsMonitor,
    },
): Promise<IUnleash> {
    const config = createConfig(opts);
    const logger = config.getLogger('server-impl.js');

    try {
        await waitForFlagResolverReady(config, logger);

        if (config.db.disableMigration) {
            logger.info('DB migrations disabled');
        } else {
            await migrateDb(config);
        }
    } catch (err) {
        logger.error('Failed to migrate db', err);
        throw err;
    }
    return createApp(config, false, fm);
}

export {
    start,
    create,
    scheduleServices,
    createDb,
    resetDb,
    getDbConfig,
    testDbPrefix,
    createTestDbName,
    dropAbandonedTestDbs,
    Controller,
    LogLevel,
    withRollbackTransaction,
    withTransactional,
    createClientFeatureToggleDelta,
    CRUDStore,
    ImportTogglesStore,
    ALL_PROJECTS,
    ALL,
    isAllProjects,
    auditEventFields,
    extractAuditInfoFromUser,
    createTestConfig,
    NoAuthUser,
    defaultFromRow,
    defaultToRow,
    isDefined,
    parseEnvVarBoolean,
    parseEnvVarNumber,
    querySchema,
    basePaginationParameters,
    migrateDb,
    flattenPayload,
    randomId,
    CUSTOM_ROOT_ROLE_TYPE,
    getVariantValue,
    UPDATE_DELTA,
    UPDATE_REVISION,
    getReferencedSegmentIds,
    getVisibleRevision,
    applyGenericQueryParams,
    normalizeQueryParams,
    parseSearchOperatorValue,
    createEventsService,
    createPatService,
    createUserService,
    SessionStore,
    createAccessService,
    metricsHelper,
    DB_TIME,
    IMPACT_METRICS_QUERY_TIME,
    EventStore,
    FakeEventStore,
    fakeImpactMetricsResolver,
    createChangeRequestAccessReadModel,
    createEnvironmentService,
    createFeatureToggleService,
    createReleasePlanMilestoneStrategyService,
    createProjectService,
    createFakeProjectService,
    findParam,
    RoleStore,
    AccessStore,
    validateSchema,
    addAjvSchema,
    applyPatch,
    createCounter,
    createGauge,
    createSummary,
    createHistogram,
    UserSubscriptionsReadModel,
    FakeUserSubscriptionsReadModel,
    AccountStore,
    FakeAccountStore,
    FakePatStore,
    FakePrivateProjectChecker,
    FakeChangeRequestAccessReadModel,
    createFakeProjectReadModel,
    createFakePrivateProjectChecker,
    createProjectReadModel,
    createPrivateProjectChecker,
    createFakeInstanceStatsService,
    createInstanceStatsService,
    SegmentReadModel,
    SegmentAccessValidator,
    FakeSegmentReadModel,
    FeaturesReadModel,
    FakeFeaturesReadModel,
    NamingService,
    compilePayloadSchema,
    PayloadSchemaStore,
    FakePayloadSchemaStore,
    FakeProjectStore,
    PayloadSchemaReadModel,
    VariantPayloadValidator,
    FakeFeatureStrategiesReadModel,
    FeatureStrategiesReadModel,
    hasJsonPayload,
    FeatureEnvironmentStore,
    ChangeRequestAccessReadModel,
    StrategyStore,
    ImportPermissionsService,
    FeatureStrategiesStore,
    TagStore,
    FeatureToggleStore,
    createTagTypeService,
    createContextService,
    createExportImportTogglesService,
    FeatureTagStore,
    ExportImportController,
    conditionalMiddleware,
    requireFeatureEnabled,
    DELTA_EVENT_TYPES,
    createKnexTransactionStarter,
    createPlaygroundService,
    advancedPlaygroundViewModel,
    withFakeTransactional,
    createAccessReadModel,
    createFakeAccessService,
    createFakeAccessReadModel,
    createFakeSegmentService,
    createSegmentService,
    createFakeSettingService,
    createSettingService,
    createFakeFeatureToggleService,
    createFakeNamingService,
    createFakeEventsService,
    createDependentFeaturesService,
    createFakeDependentFeaturesService,
    getProjectDefaultStrategy,
    getDefaultStrategy,
    corsOriginMiddleware,
    createRateLimitMiddleware,
    auditAccessMiddleware,
    ApiTokenType,
    impactRegister,
    EXTERNAL_SOURCE_SETTING_KEY,
    EnvironmentStore,
    ProjectStore,
    defaultMetricsRegister,
    Addon,
};

export type {
    Db,
    Row,
    CrudStoreConfig,
    ExternalImpactMetricsSource,
    IUnleashConfig,
    IUnleashOptions,
    IUnleashServices,
    IUnleashStores,
    LogProvider,
    IImportTogglesStore,
    WithRollbackTransaction,
    WithTransactional,
    IRole,
    Store,
    Logger,
    IProjectStats,
    AdvancedPlaygroundFeatureEvaluationResult,
    ICreateUserWithRole,
    ICreateUser,
    IUpdateUser,
    IUserUpdateFields,
    IUserLookup,
    FromQueryParams,
    ISegmentService,
    IAccessReadModel,
    IStatMonthlyTrafficUsage,
    BasePaginationParameters,
    AccessReadModel,
    Constraint,
    ClientFeatureToggleDelta,
    DeltaEvent,
    EnvironmentVisibleRevisionState,
    IQueryParam,
    PatService,
    IRoleWithPermissions,
    TransactionCreator,
    UnleashTransaction,
    ReleasePlanMilestoneWriteModel,
    ReleasePlanMilestoneStrategyWriteModel,
    ReleasePlanMilestoneStrategyService,
    IChangeRequestAccessReadModel,
    IRoleWithProject,
    ISchemaValidationErrors,
    IImportService,
    IContextFieldDto,
    Gauge,
    Counter,
    Histogram,
    Summary,
    Subscriber,
    ProjectAccess,
    IPrivateProjectChecker,
    ProductivityReportMetrics,
    ExportImportService,
    QueryOverride,
    IUserPermission,
    IFeatureUsageInfo,
    IInstanceInfo,
    IClientInstance,
    IFeaturesReadModel,
    IPayloadSchemaReadModel,
    VariantJsonPayload,
    NonMatchingVariantPayload,
    IPayloadSchemaStore,
};
export { includeCollaborators } from './features/feature-toggle/feature-projections.js';
export { projectsProjectionsParameter } from './openapi/spec/projects-view-query-parameter.js';
export * from './openapi/index.js';
export * from './types/index.js';
export * from './error/index.js';
export * from './util/index.js';
export * from './sessions/index.js';
export * from './services/index.js';
export {
    AuthorizationTokenKind,
    type ApiAuthorizationTokenKind,
    parseApiTokenV2Identifier,
} from './authentication/authorization-token.js';
export * as eventtypes from './events/index.js';
export * as interfaces from './interfaces/index.js';
export { maskSecret } from './services/api-token-service.js';
export { enrichContextWithIp } from './features/frontend-api/create-context.js';
