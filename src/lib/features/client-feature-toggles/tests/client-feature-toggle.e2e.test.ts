import supertest, { type Test } from 'supertest';
import createStores from '../../../../test/fixtures/store.js';
import getLogger from '../../../../test/fixtures/no-logger.js';
import getApp from '../../../app.js';
import { createServices } from '../../../services/index.js';
import FeatureController, {
    responseCacheKey,
} from '../client-feature-toggle.controller.js';
// eslint-disable-next-line import/no-extraneous-dependencies
import hashSum from 'hash-sum';
import { createTestConfig } from '../../../../test/config/test-config.js';
import { secondsToMilliseconds } from 'date-fns';
import { ClientSpecService } from '../../../services/client-spec-service.js';
import type { Application } from 'express';
import type { IFlagResolver } from '../../../types/index.js';
import type { IFeatureToggleQuery } from '../../../types/model.js';
import type TestAgent from 'supertest/lib/agent.d.ts';

import { vi } from 'vitest';

let app: Application;

async function getSetup() {
    const base = `/random${Math.round(Math.random() * 1000)}`;
    const stores = createStores();
    const config = createTestConfig({
        server: { baseUriPath: base },
        experimental: {
            flags: {
                allowDeprecatedApiTokenMiddleware: true,
            },
        },
    });
    const services = createServices(stores, config);

    app = await getApp(config, stores, services);

    return {
        base,
        clientFeatureToggleStore: stores.clientFeatureToggleStore,
        request: supertest(app),
    };
}

const callGetAll = async (controller: FeatureController) => {
    await controller.getAll(
        // @ts-expect-error
        { query: {}, header: () => undefined, headers: {} },
        {
            json: () => {},
            setHeader: () => undefined,
            end: () => {},
        },
    );
};

const buildController = ({
    cachingEnabled,
    getMaxRevisionId = () => 1,
}: {
    cachingEnabled: boolean;
    getMaxRevisionId?: () => number;
}) => {
    const getClientFeatures = vi.fn().mockReturnValue([]);
    const getActiveSegmentsForClient = vi.fn().mockReturnValue([]);
    const clientSpecService = new ClientSpecService({ getLogger });
    const openApiService = {
        respondWithValidation: vi.fn().mockReturnValue({}),
        validPath: vi.fn().mockReturnValue(vi.fn()),
        serializeWithValidation: vi.fn(() => Buffer.from('[]')),
    };
    const clientFeatureToggleService = {
        getClientFeatures,
        getActiveSegmentsForClient,
    };
    const featureToggleService = { getClientFeatures };
    const configurationRevisionService = { getMaxRevisionId };

    const controller = new FeatureController(
        {
            clientSpecService,
            // @ts-expect-error due to partial implementation
            openApiService,
            // @ts-expect-error due to partial implementation
            clientFeatureToggleService,
            // @ts-expect-error due to partial implementation
            featureToggleService,
            // @ts-expect-error due to partial implementation
            configurationRevisionService,
        },
        {
            getLogger,
            clientFeatureCaching: {
                enabled: cachingEnabled,
                maxAge: secondsToMilliseconds(10),
            },
            flagResolver,
        },
    );

    return { controller, getClientFeatures };
};

let base: string;
let request: TestAgent<Test>;

let flagResolver: Partial<IFlagResolver>;

beforeEach(async () => {
    const setup = await getSetup();
    base = setup.base;
    request = setup.request;
    flagResolver = {
        isEnabled: () => {
            return false;
        },
        getVariant: () => {
            return {
                name: 'disabled',
                feature_enabled: false,
                enabled: false,
            };
        },
    };
});

test('should get empty getFeatures via client', () => {
    expect.assertions(1);
    return request
        .get(`${base}/api/client/features`)
        .expect('Content-Type', /json/)
        .expect(200)
        .expect((res) => {
            expect(res.body.features.length === 0).toBe(true);
        });
});

test('if caching is enabled should memoize', async () => {
    const { controller, getClientFeatures } = buildController({
        cachingEnabled: true,
    });

    await callGetAll(controller);
    await callGetAll(controller);

    expect(getClientFeatures).toHaveBeenCalledTimes(1);
});

test('if caching is not enabled all calls goes to service', async () => {
    const { controller, getClientFeatures } = buildController({
        cachingEnabled: false,
    });

    await callGetAll(controller);
    await callGetAll(controller);

    expect(getClientFeatures).toHaveBeenCalledTimes(2);
});

test('two queries that collide under the ETag hash get separate cache keys', () => {
    const revisionId = 1;
    const query: IFeatureToggleQuery = {
        environment: 'development',
        inlineSegmentConstraints: true,
    };
    const colliding: IFeatureToggleQuery = {
        ...query,
        namePrefix: '49cf0a38om',
    };

    expect(hashSum(query)).toBe(hashSum(colliding));

    expect(responseCacheKey(query, revisionId)).not.toBe(
        responseCacheKey(colliding, revisionId),
    );
});

test('a new revision produces a new cache key for the same query', () => {
    const query: IFeatureToggleQuery = {
        environment: 'development',
        inlineSegmentConstraints: true,
    };

    expect(responseCacheKey(query, 1)).not.toBe(responseCacheKey(query, 2));
});
