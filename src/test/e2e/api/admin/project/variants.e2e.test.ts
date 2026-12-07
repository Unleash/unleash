import {
    type IUnleashTest,
    setupAppWithCustomConfig,
} from '../../../helpers/test-helper.js';
import dbInit, { type ITestDb } from '../../../helpers/database-init.js';
import getLogger from '../../../../fixtures/no-logger.js';
import * as jsonpatch from 'fast-json-patch/index.mjs';
import { type IVariant, WeightType } from '../../../../../lib/types/model.js';
import { DEFAULT_ENV } from '../../../../../lib/server-impl.js';
import { FEATURE_ENVIRONMENT_VARIANTS_UPDATED } from '../../../../../lib/events/index.js';

let app: IUnleashTest;
let db: ITestDb;

beforeAll(async () => {
    db = await dbInit('project_feature_variants_api_serial', getLogger);
    app = await setupAppWithCustomConfig(
        db.stores,
        {
            experimental: {
                flags: {
                    strictSchemaValidation: true,
                    enableLegacyVariants: true,
                },
            },
        },
        db.rawDatabase,
    );
});

afterAll(async () => {
    await app.destroy();
    await db.destroy();
});

test('Can get variants for a feature', async () => {
    const featureName = 'feature-variants';
    const variantName = 'fancy-variant';
    await db.stores.featureToggleStore.create('default', {
        name: featureName,
        createdByUserId: 9999,
    });
    await db.stores.featureEnvironmentStore.addEnvironmentToFeature(
        featureName,
        DEFAULT_ENV,
        true,
    );
    await db.stores.featureEnvironmentStore.addVariantsToFeatureEnvironment(
        featureName,
        DEFAULT_ENV,
        [
            {
                name: variantName,
                stickiness: 'default',
                weight: 1000,
                weightType: WeightType.VARIABLE,
            },
        ],
    );
    await app.request
        .get(
            `/api/admin/projects/default/features/${featureName}/environments/${DEFAULT_ENV}/variants`,
        )
        .expect(200)
        .expect((res) => {
            expect(res.body.version).toBe(1);
            expect(res.body.variants).toHaveLength(1);
            expect(res.body.variants[0].name).toBe(variantName);
        });
});

test('Cannot get variants for a feature through a different project path', async () => {
    const featureName = 'feature-variants-cross-project';
    await db.stores.featureToggleStore.create('default', {
        name: featureName,
        createdByUserId: 9999,
    });
    await db.stores.featureEnvironmentStore.addEnvironmentToFeature(
        featureName,
        DEFAULT_ENV,
        true,
    );
    await db.stores.featureEnvironmentStore.addVariantsToFeatureEnvironment(
        featureName,
        DEFAULT_ENV,
        [
            {
                name: 'variant-hidden-by-project-scope',
                stickiness: 'default',
                weight: 1000,
                weightType: WeightType.VARIABLE,
            },
        ],
    );

    await app.request
        .get(
            `/api/admin/projects/not-default/features/${featureName}/environments/${DEFAULT_ENV}/variants`,
        )
        .expect(404);
});

test('Trying to do operations on a non-existing feature yields 404', async () => {
    await app.request
        .get(
            '/api/admin/projects/default/features/non-existing-feature/variants',
        )
        .expect(404);
    const variants = [
        {
            name: 'variant-put-overwrites',
            stickiness: 'default',
            weight: 1000,
            weightType: WeightType.VARIABLE,
        },
    ];
    await app.request
        .put(
            '/api/admin/projects/default/features/non-existing-feature/variants',
        )
        .send(variants)
        .expect(404);

    const newVariants: IVariant[] = [];
    const observer = jsonpatch.observe(newVariants);
    newVariants.push({
        name: 'variant1',
        stickiness: 'default',
        weight: 700,
        weightType: WeightType.VARIABLE,
    });
    const patch = jsonpatch.generate(observer);
    await app.request
        .patch(
            '/api/admin/projects/default/features/non-existing-feature/variants',
        )
        .send(patch)
        .expect(404);
});

test('Can push variants to multiple environments', async () => {
    const featureName = 'feature-to-override';
    const variant = (name: string, weight: number) => ({
        name,
        stickiness: 'default',
        weight,
        weightType: WeightType.VARIABLE,
    });
    await db.stores.featureToggleStore.create('default', {
        name: featureName,
        createdByUserId: 9999,
    });
    await db.stores.featureEnvironmentStore.addEnvironmentToFeature(
        featureName,
        'development',
        true,
    );
    await db.stores.featureEnvironmentStore.addEnvironmentToFeature(
        featureName,
        'production',
        true,
    );
    await db.stores.featureEnvironmentStore.addVariantsToFeatureEnvironment(
        featureName,
        'development',
        [
            variant('dev-variant-1', 250),
            variant('dev-variant-2', 250),
            variant('dev-variant-3', 250),
            variant('dev-variant-4', 250),
        ],
    );
    await db.stores.featureEnvironmentStore.addVariantsToFeatureEnvironment(
        featureName,
        'production',
        [variant('prod-variant', 1000)],
    );

    const overrideWith = {
        variants: [
            variant('new-variant-1', 500),
            variant('new-variant-2', 500),
        ],
        environments: ['development', 'production'],
    };

    await app.request
        .put(
            `/api/admin/projects/default/features/${featureName}/variants-batch`,
        )
        .send(overrideWith)
        .expect(200)
        .expect((res) => {
            expect(res.body.version).toBe(1);
            expect(res.body.variants).toHaveLength(2);
            expect(res.body.variants[0].name).toBe('new-variant-1');
            expect(res.body.variants[1].name).toBe('new-variant-2');
        });

    await app.request
        .get(
            `/api/admin/projects/default/features/${featureName}?variantEnvironments=true`,
        )
        .expect((res) => {
            const environments = res.body.environments;
            expect(environments).toHaveLength(2);
            const developmentVariants = environments.find(
                (x) => x.name === 'development',
            ).variants;
            const productionVariants = environments.find(
                (x) => x.name === 'production',
            ).variants;
            expect(developmentVariants).toHaveLength(2);
            expect(productionVariants).toHaveLength(2);
            expect(developmentVariants[0].name).toBe('new-variant-1');
            expect(developmentVariants[1].name).toBe('new-variant-2');
        });
});

test("Returns proper error if project and/or feature flag doesn't exist", async () => {
    await app.request
        .put(
            `/api/admin/projects/nonexistent/features/undefined/variants-batch`,
        )
        .send({
            variants: [
                {
                    name: 'new-variant-1',
                    stickiness: 'default',
                    weight: 500,
                    weightType: WeightType.VARIABLE,
                },
            ],
            environments: ['development', 'production'],
        })
        .expect(404);
});

const originalVariant: IVariant = {
    name: 'original-variant',
    stickiness: 'default',
    weight: 1000,
    weightType: WeightType.VARIABLE,
};

const setupFeatureFlag = async (featureName: string) => {
    await db.stores.featureToggleStore.create('default', {
        name: featureName,
        createdByUserId: 9999,
    });
    await db.stores.featureEnvironmentStore.addEnvironmentToFeature(
        featureName,
        DEFAULT_ENV,
        true,
    );
    await db.stores.featureEnvironmentStore.addVariantsToFeatureEnvironment(
        featureName,
        DEFAULT_ENV,
        [originalVariant],
    );
};

const expectVariantsUnchanged = async (featureName: string) => {
    await app.request
        .get(
            `/api/admin/projects/default/features/${featureName}/environments/${DEFAULT_ENV}/variants`,
        )
        .expect(200)
        .expect((res) => {
            expect(res.body.variants).toHaveLength(1);
            expect(res.body.variants[0].name).toBe(originalVariant.name);
        });
};

test('Rejects a variants patch that points outside the variants', async () => {
    const featureName = 'feature-variants-outside-pointer';
    await setupFeatureFlag(featureName);

    try {
        await app.request
            .patch(
                `/api/admin/projects/default/features/${featureName}/environments/${DEFAULT_ENV}/variants`,
            )
            .send([
                { op: 'copy', from: '/0/constructor', path: '/1' },
                { op: 'add', path: '/1/prototype/extra', value: 'yes' },
                { op: 'remove', path: '/1' },
            ])
            .expect(400);
        expect(({} as any).extra).toBeUndefined();
        await expectVariantsUnchanged(featureName);
    } finally {
        delete (Object.prototype as any).extra;
    }
});

test('Stores no variants event when the variants cannot be saved', async () => {
    const featureName = 'feature-variants-failed-write';
    // jsonb rejects \u0000
    const unsavableVariant = {
        ...originalVariant,
        name: 'new-variant',
        payload: { type: 'string', value: 'a\u0000b' },
    };
    await setupFeatureFlag(featureName);

    await app.request
        .put(
            `/api/admin/projects/default/features/${featureName}/environments/${DEFAULT_ENV}/variants`,
        )
        .send([unsavableVariant])
        .expect(400);
    await app.request
        .patch(
            `/api/admin/projects/default/features/${featureName}/environments/${DEFAULT_ENV}/variants`,
        )
        .send([{ op: 'add', path: '/1', value: unsavableVariant }])
        .expect(400);
    await app.request
        .put(
            `/api/admin/projects/default/features/${featureName}/variants-batch`,
        )
        .send({ variants: [unsavableVariant], environments: [DEFAULT_ENV] })
        .expect(400);

    await expectVariantsUnchanged(featureName);
    // no variants event should be stored
    const { body } = await app.getRecordedEvents({
        feature: `IS:${featureName}`,
        type: `IS:${FEATURE_ENVIRONMENT_VARIANTS_UPDATED}`,
    });
    expect(body.events).toEqual([]);
});

describe('cross-project variant mutations are rejected', () => {
    beforeAll(async () => {
        await db.stores.projectStore.create({
            id: 'malicious-project',
            name: 'malicious-project',
            description: '',
            mode: 'open',
        });
    });

    test('variants-batch cannot overwrite a feature from another project', async () => {
        const featureName = 'cross-project-variants-batch';
        await setupFeatureFlag(featureName);

        await app.request
            .put(
                `/api/admin/projects/malicious-project/features/${featureName}/variants-batch`,
            )
            .send({
                variants: [
                    {
                        name: 'injected-variant',
                        stickiness: 'default',
                        weight: 1000,
                        weightType: WeightType.VARIABLE,
                    },
                ],
                environments: [DEFAULT_ENV],
            })
            .expect(404);

        await expectVariantsUnchanged(featureName);
    });

    test('PUT environment variants cannot overwrite a feature from another project', async () => {
        const featureName = 'cross-project-variants-put';
        await setupFeatureFlag(featureName);

        await app.request
            .put(
                `/api/admin/projects/malicious-project/features/${featureName}/environments/${DEFAULT_ENV}/variants`,
            )
            .send([
                {
                    name: 'injected-variant',
                    stickiness: 'default',
                    weight: 1000,
                    weightType: WeightType.VARIABLE,
                },
            ])
            .expect(404);

        await expectVariantsUnchanged(featureName);
    });

    test('PATCH environment variants cannot overwrite a feature from another project', async () => {
        const featureName = 'cross-project-variants-patch';
        await setupFeatureFlag(featureName);

        const patch: IVariant[] = [];
        const observer = jsonpatch.observe(patch);
        patch.push({
            name: 'injected-variant',
            stickiness: 'default',
            weight: 1000,
            weightType: WeightType.VARIABLE,
        });

        await app.request
            .patch(
                `/api/admin/projects/malicious-project/features/${featureName}/environments/${DEFAULT_ENV}/variants`,
            )
            .send(jsonpatch.generate(observer))
            .expect(404);

        await expectVariantsUnchanged(featureName);
    });
});
