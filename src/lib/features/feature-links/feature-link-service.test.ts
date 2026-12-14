import { createFakeFeatureLinkService } from './createFeatureLinkService.js';
import type { IAuditUser, IUnleashConfig } from '../../types/index.js';
import getLogger from '../../../test/fixtures/no-logger.js';
import {
    BadDataError,
    NotFoundError,
    OperationDeniedError,
} from '../../error/index.js';
import { fakeImpactMetricsResolver } from '../../../test/fixtures/fake-impact-metrics.js';
import { FakeFeaturesReadModel } from '../feature-toggle/fakes/fake-features-read-model.js';

const existingFeature = new FakeFeaturesReadModel({ featureExists: true });

test('create, update and delete feature link', async () => {
    const flagResolver = { impactMetrics: fakeImpactMetricsResolver() };
    const { featureLinkStore, featureLinkService } =
        createFakeFeatureLinkService(
            {
                getLogger,
                flagResolver,
            } as unknown as IUnleashConfig,
            { featuresReadModel: existingFeature },
        );

    flagResolver.impactMetrics.defineCounter(
        'feature_link_count',
        'Count of feature links',
    );

    const link = await featureLinkService.createLink(
        'default',
        {
            featureName: 'feature',
            url: 'complex.example.com',
            title: 'some title',
        },
        {} as IAuditUser,
    );
    expect(link).toMatchObject({
        featureName: 'feature',
        url: 'https://complex.example.com',
        title: 'some title',
        domain: 'example',
    });

    expect(
        flagResolver.impactMetrics.counters.get('feature_link_count')!.value,
    ).toBe(1);

    const newLink = await featureLinkService.updateLink(
        { projectId: 'default', linkId: link.id },
        {
            title: 'new title',
            url: 'https://example1.com',
            featureName: 'feature',
        },
        {} as IAuditUser,
    );
    expect(newLink).toMatchObject({
        featureName: 'feature',
        url: 'https://example1.com',
        title: 'new title',
        domain: 'example1',
    });

    await featureLinkService.deleteLink(
        { projectId: 'default', linkId: link.id },
        {} as IAuditUser,
    );
    expect(await featureLinkStore.getAll()).toMatchObject([]);
});

test('cannot delete/update non existent link', async () => {
    const flagResolver = { impactMetrics: fakeImpactMetricsResolver() };
    const { featureLinkService } = createFakeFeatureLinkService({
        getLogger,
        flagResolver,
    } as unknown as IUnleashConfig);

    await expect(
        featureLinkService.updateLink(
            { projectId: 'default', linkId: 'nonexistent' },
            {
                title: 'new title',
                url: 'https://example1.com',
                featureName: 'feature',
            },
            {} as IAuditUser,
        ),
    ).rejects.toThrow(NotFoundError);
    await expect(
        featureLinkService.deleteLink(
            { projectId: 'default', linkId: 'nonexistent' },
            {} as IAuditUser,
        ),
    ).rejects.toThrow(NotFoundError);
});

test('cannot move a link to another feature', async () => {
    const flagResolver = { impactMetrics: fakeImpactMetricsResolver() };
    const { featureLinkStore, featureLinkService } =
        createFakeFeatureLinkService(
            {
                getLogger,
                flagResolver,
            } as unknown as IUnleashConfig,
            { featuresReadModel: existingFeature },
        );
    const link = await featureLinkService.createLink(
        'default',
        { featureName: 'feature', url: 'example.com', title: 'title' },
        {} as IAuditUser,
    );

    await expect(
        featureLinkService.updateLink(
            { projectId: 'default', linkId: link.id },
            {
                featureName: 'other-feature',
                url: 'example.com',
                title: 'title',
            },
            {} as IAuditUser,
        ),
    ).rejects.toThrow(NotFoundError);
    expect(await featureLinkStore.get(link.id)).toMatchObject({
        featureName: 'feature',
    });
});

test('cannot create/update invalid link', async () => {
    const flagResolver = { impactMetrics: fakeImpactMetricsResolver() };
    const { featureLinkService } = createFakeFeatureLinkService(
        {
            getLogger,
            flagResolver,
        } as unknown as IUnleashConfig,
        { featuresReadModel: existingFeature },
    );

    await expect(
        featureLinkService.createLink(
            'irrelevant',
            {
                featureName: 'irrelevant',
                url: '%example.com',
                title: 'irrelevant',
            },
            {} as IAuditUser,
        ),
    ).rejects.toThrow(BadDataError);

    await expect(
        featureLinkService.updateLink(
            { projectId: 'irrelevant', linkId: 'irrelevant' },
            {
                title: 'irrelevant',
                url: '%example.com',
                featureName: 'irrelevant',
            },
            {} as IAuditUser,
        ),
    ).rejects.toThrow(BadDataError);
});

test('cannot create link for non-existent feature', async () => {
    const flagResolver = { impactMetrics: fakeImpactMetricsResolver() };
    const nonExistingFeature = new FakeFeaturesReadModel({
        featureExistsInProject: false,
    });
    const { featureLinkService } = createFakeFeatureLinkService(
        {
            getLogger,
            flagResolver,
        } as unknown as IUnleashConfig,
        { featuresReadModel: nonExistingFeature },
    );

    await expect(
        featureLinkService.createLink(
            'default',
            {
                featureName: 'non-existent-feature',
                url: 'example.com',
                title: 'some title',
            },
            {} as IAuditUser,
        ),
    ).rejects.toThrow(NotFoundError);
});

test('cannot exceed allowed link count', async () => {
    const flagResolver = { impactMetrics: fakeImpactMetricsResolver() };
    const { featureLinkService } = createFakeFeatureLinkService(
        {
            getLogger,
            flagResolver,
        } as unknown as IUnleashConfig,
        { featuresReadModel: existingFeature },
    );

    for (let i = 0; i < 10; i++) {
        await featureLinkService.createLink(
            'default',
            {
                featureName: 'feature',
                url: 'example.com',
                title: 'some title',
            },
            {} as IAuditUser,
        );
    }

    await expect(
        featureLinkService.createLink(
            'default',
            {
                featureName: 'feature',
                url: 'example.com',
                title: 'some title',
            },
            {} as IAuditUser,
        ),
    ).rejects.toThrow(OperationDeniedError);
});
