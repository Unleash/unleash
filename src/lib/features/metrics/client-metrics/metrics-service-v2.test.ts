import ClientMetricsServiceV2 from './metrics-service-v2.js';

import getLogger from '../../../../test/fixtures/no-logger.js';

import createStores from '../../../../test/fixtures/store.js';
import EventEmitter from 'events';
import { LastSeenService } from '../last-seen/last-seen-service.js';
import type {
    IClientMetricsStoreV2,
    IFlagResolver,
    IUnleashConfig,
} from '../../../../lib/types/index.js';
import { createTestConfig } from '../../../../test/config/test-config.js';
import { endOfDay, startOfHour, subDays, subHours } from 'date-fns';
import type { IClientMetricsEnv } from './client-metrics-store-v2-type.js';
import { UnknownFlagsService } from '../unknown-flags/unknown-flags-service.js';
import { impactRegister } from '../impact/impact-register.js';

import { vi } from 'vitest';

const allFlagsEnabled = { isEnabled: () => true };

function initClientMetrics(
    flagResolver: Pick<IFlagResolver, 'isEnabled'> = allFlagsEnabled,
) {
    const stores = createStores();

    const eventBus = new EventEmitter();
    eventBus.emit = vi.fn(() => true);

    const config = {
        eventBus,
        getLogger,
        flagResolver,
    } as unknown as IUnleashConfig;

    const lastSeenService = new LastSeenService(
        {
            lastSeenStore: stores.lastSeenStore,
        },
        config,
    );
    lastSeenService.updateLastSeen = vi.fn();
    const unknownFlagsService = new UnknownFlagsService(
        {
            unknownFlagsStore: stores.unknownFlagsStore,
        },
        config,
    );

    const service = new ClientMetricsServiceV2(
        stores,
        config,
        lastSeenService,
        unknownFlagsService,
    );
    return { clientMetricsService: service, eventBus, lastSeenService, stores };
}

test('only buffers metrics for application names within the database length limit', async () => {
    const { clientMetricsService, stores } = initClientMetrics();
    vi.spyOn(
        stores.clientMetricsStoreV2,
        'getFeatureFlagNames',
    ).mockResolvedValue(['checkout']);
    const write = vi.spyOn(stores.clientMetricsStoreV2, 'batchInsertMetrics');
    const validName = "api-checkout (prod) [EU] | team's app;".padEnd(255, 'a');
    const stop = startOfHour(new Date()).toISOString();
    const bucket = {
        start: stop,
        stop,
        toggles: { checkout: { yes: 1, no: 0 } },
    };

    await clientMetricsService.registerClientMetrics(
        { appName: validName, bucket },
        '127.0.0.1',
        'default',
    );
    await clientMetricsService.registerClientMetrics(
        { appName: `${validName}a`, bucket },
        '127.0.0.1',
        'default',
    );
    await clientMetricsService.bulkAdd();

    expect(write).toHaveBeenCalledExactlyOnceWith([
        expect.objectContaining({
            appName: validName,
            featureName: 'checkout',
            yes: 1,
        }),
    ]);
});

test('process metrics properly', async () => {
    const { clientMetricsService, eventBus, lastSeenService, stores } =
        initClientMetrics();

    stores.clientMetricsStoreV2.getFeatureFlagNames = vi
        .fn<() => Promise<string[]>>()
        .mockResolvedValue(['myCoolToggle', 'myOtherToggle']);

    const environment = 'test';
    await clientMetricsService.registerClientMetrics(
        {
            appName: 'test',
            bucket: {
                start: '1982-07-25T12:00:00.000Z',
                stop: '2023-07-25T12:00:00.000Z',
                toggles: {
                    myCoolToggle: {
                        yes: 25,
                        no: 42,
                        variants: {
                            blue: 6,
                            green: 15,
                            red: 46,
                        },
                    },
                    myOtherToggle: {
                        yes: 0,
                        no: 100,
                    },
                },
            },
        },
        '127.0.0.1',
        environment,
    );

    expect(eventBus.emit).toHaveBeenCalledTimes(1);
    expect(lastSeenService.updateLastSeen).toHaveBeenCalledTimes(1);
});

test('process metrics properly even when some names are not url friendly, filtering out invalid names when flag is on', async () => {
    const { clientMetricsService, eventBus, lastSeenService } =
        initClientMetrics();
    const environment = 'test';
    await clientMetricsService.registerClientMetrics(
        {
            appName: 'test',
            bucket: {
                start: '1982-07-25T12:00:00.000Z',
                stop: '2023-07-25T12:00:00.000Z',
                toggles: {
                    'not url friendly ☹': {
                        yes: 0,
                        no: 100,
                    },
                },
            },
        },
        '127.0.0.1',
        environment,
    );

    // only toggle with a bad name gets filtered out
    expect(eventBus.emit).not.toHaveBeenCalled();
    expect(lastSeenService.updateLastSeen).not.toHaveBeenCalled();
});

test('get daily client metrics for a toggle', async () => {
    const yesterday = subDays(new Date(), 1);
    const twoDaysAgo = subDays(new Date(), 2);
    const threeDaysAgo = subDays(new Date(), 3);
    const baseData = {
        featureName: 'feature',
        appName: 'test',
        environment: 'development',
        yes: 0,
        no: 0,
    };
    const clientMetricsStoreV2 = {
        getMetricsForFeatureToggleV2(
            _featureName: string,
            _hoursBack?: number,
        ): Promise<IClientMetricsEnv[]> {
            return Promise.resolve([
                {
                    ...baseData,
                    timestamp: endOfDay(yesterday),
                    yes: 2,
                    no: 1,
                    variants: { a: 1, b: 1 },
                },
            ]);
        },
    } as IClientMetricsStoreV2;
    const config = {
        flagResolver: {
            isEnabled() {
                return true;
            },
        },
        getLogger() {},
    } as unknown as IUnleashConfig;
    const lastSeenService = {} as LastSeenService;
    const unknownFlagsService = {} as UnknownFlagsService;
    const service = new ClientMetricsServiceV2(
        { clientMetricsStoreV2 },
        config,
        lastSeenService,
        unknownFlagsService,
    );

    const metrics = await service.getClientMetricsForToggle('feature', 3 * 24);

    expect(metrics).toMatchObject([
        { ...baseData, timestamp: endOfDay(threeDaysAgo) },
        { ...baseData, timestamp: endOfDay(twoDaysAgo) },
        {
            ...baseData,
            timestamp: endOfDay(yesterday),
            yes: 2,
            no: 1,
            variants: { a: 1, b: 1 },
        },
    ]);
});

test('get hourly client metrics for a toggle', async () => {
    const hourAgo = startOfHour(subHours(new Date(), 1));
    const thisHour = startOfHour(new Date());
    const baseData = {
        featureName: 'feature',
        appName: 'test',
        environment: 'development',
        yes: 0,
        no: 0,
    };
    const clientMetricsStoreV2 = {
        getMetricsForFeatureToggleV2(
            _featureName: string,
            _hoursBack?: number,
        ): Promise<IClientMetricsEnv[]> {
            return Promise.resolve([
                {
                    ...baseData,
                    timestamp: thisHour,
                    yes: 2,
                    no: 1,
                    variants: { a: 1, b: 1 },
                },
            ]);
        },
    } as IClientMetricsStoreV2;
    const config = {
        flagResolver: {
            isEnabled() {
                return true;
            },
        },
        getLogger() {},
    } as unknown as IUnleashConfig;
    const lastSeenService = {} as LastSeenService;
    const unknownFlagsService = {} as UnknownFlagsService;
    const service = new ClientMetricsServiceV2(
        { clientMetricsStoreV2 },
        config,
        lastSeenService,
        unknownFlagsService,
    );

    const metrics = await service.getClientMetricsForToggle('feature', 2);

    expect(metrics).toMatchObject([
        { ...baseData, timestamp: hourAgo },
        {
            ...baseData,
            timestamp: thisHour,
            yes: 2,
            no: 1,
            variants: { a: 1, b: 1 },
        },
    ]);
});

type MetricSetup = {
    enabledCount: number;
    variantCount: number;
    enabledDailyCount: number;
    variantDailyCount: number;
    limit: number;
};
const setupMetricsService = ({
    enabledCount,
    variantCount,
    enabledDailyCount,
    variantDailyCount,
    limit,
}: MetricSetup) => {
    let aggregationCalled = false;
    let recordedWarning = '';

    const clientMetricsStoreV2 = {
        aggregateDailyMetrics() {
            aggregationCalled = true;
            return Promise.resolve();
        },
        countPreviousDayHourlyMetricsBuckets() {
            return { enabledCount, variantCount };
        },
        countPreviousDayMetricsBuckets() {
            return {
                enabledCount: enabledDailyCount,
                variantCount: variantDailyCount,
            };
        },
    } as unknown as IClientMetricsStoreV2;
    const config = {
        flagResolver: {
            isEnabled() {
                return true;
            },
            getVariant() {
                return { payload: { value: limit } };
            },
        },
        getLogger() {
            return {
                warn(message: string) {
                    recordedWarning = message;
                },
            };
        },
    } as unknown as IUnleashConfig;
    const lastSeenService = {} as LastSeenService;
    const unknownFlagsService = {} as UnknownFlagsService;
    const service = new ClientMetricsServiceV2(
        { clientMetricsStoreV2 },
        config,
        lastSeenService,
        unknownFlagsService,
    );
    return {
        service,
        aggregationCalled: () => aggregationCalled,
        recordedWarning: () => recordedWarning,
    };
};

test('do not aggregate previous day metrics when metrics already calculated', async () => {
    const { service, recordedWarning, aggregationCalled } = setupMetricsService(
        {
            enabledCount: 2,
            variantCount: 4,
            enabledDailyCount: 2,
            variantDailyCount: 4,
            limit: 6,
        },
    );

    await service.aggregateDailyMetrics();

    expect(recordedWarning()).toBe('');
    expect(aggregationCalled()).toBe(false);
});

test('do not aggregate previous day metrics when metrics count is below limit', async () => {
    const { service, recordedWarning, aggregationCalled } = setupMetricsService(
        {
            enabledCount: 2,
            variantCount: 4,
            enabledDailyCount: 0,
            variantDailyCount: 0,
            limit: 5,
        },
    );

    await service.aggregateDailyMetrics();

    expect(recordedWarning()).toBe(
        'Skipping previous day metrics aggregation. Too many results. Expected max value: 5, Actual value: 6',
    );
    expect(aggregationCalled()).toBe(false);
});

test('aggregate previous day metrics', async () => {
    const { service, recordedWarning, aggregationCalled } = setupMetricsService(
        {
            enabledCount: 2,
            variantCount: 4,
            enabledDailyCount: 0,
            variantDailyCount: 0,
            limit: 6,
        },
    );

    await service.aggregateDailyMetrics();

    expect(recordedWarning()).toBe('');
    expect(aggregationCalled()).toBe(true);
});

test('stores an impact metric at the size limits and drops the ones above them', async () => {
    const { flagResolver: defaultFlags } = createTestConfig();
    const { clientMetricsService } = initClientMetrics(defaultFlags);
    const nameAtLimit = 'n'.repeat(200);
    const nameAboveLimit = 'n'.repeat(201);
    const histogram = ({
        name,
        help = 'h'.repeat(500),
        bucketCount = 30,
    }: {
        name: string;
        help?: string;
        bucketCount?: number;
    }) => ({
        name,
        help,
        type: 'histogram' as const,
        samples: [
            {
                count: 1,
                sum: 1,
                buckets: Array.from({ length: bucketCount }, (_, index) => ({
                    le: index,
                    count: 1,
                })),
            },
        ],
    });

    await clientMetricsService.registerImpactMetrics([
        histogram({ name: nameAtLimit }),
    ]);
    await clientMetricsService.registerImpactMetrics([
        histogram({ name: nameAboveLimit }),
    ]);
    await clientMetricsService.registerImpactMetrics([
        histogram({ name: 'help_above_limit', help: 'h'.repeat(501) }),
    ]);
    await clientMetricsService.registerImpactMetrics([
        histogram({ name: 'buckets_above_limit', bucketCount: 31 }),
    ]);

    const storedNames = [
        nameAtLimit,
        nameAboveLimit,
        'help_above_limit',
        'buckets_above_limit',
    ].filter((name) => Boolean(impactRegister.getSingleMetric(name)));
    expect(storedNames).toEqual([nameAtLimit]);
});

test('defining a histogram that SDKs already report to keeps what they reported', async () => {
    const { flagResolver: defaultFlags } = createTestConfig();
    const { clientMetricsService } = initClientMetrics(defaultFlags);
    await clientMetricsService.registerImpactMetrics([
        {
            name: 'payment_duration',
            help: 'payment duration',
            type: 'histogram',
            samples: [
                {
                    count: 3,
                    sum: 1.2,
                    buckets: [
                        { le: 0.5, count: 2 },
                        { le: '+Inf', count: 3 },
                    ],
                },
            ],
        },
    ]);

    clientMetricsService.defineImpactMetric('payment_duration', 'histogram');

    const reported =
        await impactRegister.getSingleMetricAsString('payment_duration');
    expect(reported).toBe(
        [
            '# HELP payment_duration payment duration',
            '# TYPE payment_duration histogram',
            'payment_duration_bucket{metric_type="histogram",origin="sdk",le="0.5"} 2',
            'payment_duration_bucket{metric_type="histogram",origin="sdk",le="+Inf"} 3',
            'payment_duration_sum{metric_type="histogram",origin="sdk"} 1.2',
            'payment_duration_count{metric_type="histogram",origin="sdk"} 3',
        ].join('\n'),
    );
});
