import FakeProjectStore from '../../../test/fixtures/fake-project-store.js';
import { FakeDynamicConfigReadModel } from '../dynamic-config/fake-dynamic-config-read-model.js';
import { FakeFeaturesReadModel } from '../feature-toggle/fakes/fake-features-read-model.js';
import type { IFeatureNaming } from '../../types/index.js';
import { createFakeNamingService } from './createNamingService.js';

const setup = async (
    featureNaming: IFeatureNaming = { pattern: 'testpattern.+' },
) => {
    const projectStore = new FakeProjectStore();
    await projectStore.create({
        id: 'pattern-validation',
        name: 'pattern-validation',
        featureNaming,
    });
    return createFakeNamingService({ projectStore });
};

test("a name outside the project's naming pattern is refused with the pattern, its example and description", async () => {
    const namingService = await setup({
        pattern: 'testpattern.+',
        example: 'testpattern-one!',
        description: 'naming description',
    });

    await expect(
        namingService.assertNameMatchesProjectPattern(
            'other-feature',
            'pattern-validation',
        ),
    ).rejects.toMatchObject({
        name: 'PatternError',
        message: `The name "other-feature" does not match the project's naming pattern: "testpattern.+". Here's an example of a name that does match the pattern: "testpattern-one!"." The pattern's description is: "naming description"`,
    });
});

test("a name matching the project's naming pattern is accepted", async () => {
    const namingService = await setup();

    await expect(
        namingService.assertNameMatchesProjectPattern(
            'testpattern-feature',
            'pattern-validation',
        ),
    ).resolves.toBeUndefined();
});

test('any name is accepted in a project that does not exist', async () => {
    const namingService = await setup();

    await expect(
        namingService.assertNameMatchesProjectPattern(
            'other-feature',
            'project-that-does-not-exist',
        ),
    ).resolves.toBeUndefined();
});

test('a failure to read the project is not mistaken for a valid name', async () => {
    const readFailure = new Error('connection lost');
    const namingService = createFakeNamingService({
        projectStore: {
            get: async () => {
                throw readFailure;
            },
        },
    });

    await expect(
        namingService.assertNameMatchesProjectPattern(
            'other-feature',
            'pattern-validation',
        ),
    ).rejects.toBe(readFailure);
});

test('a name used by neither a flag nor a dynamic configuration is available', async () => {
    const namingService = createFakeNamingService();

    await expect(
        namingService.assertValidNewName('checkout'),
    ).resolves.toBeUndefined();
});

test('a name used by an active flag is refused', async () => {
    const namingService = createFakeNamingService({
        featuresReadModel: new FakeFeaturesReadModel({ nameStatus: 'active' }),
    });

    await expect(
        namingService.assertValidNewName('checkout'),
    ).rejects.toMatchObject({
        name: 'NameExistsError',
        message: 'A flag with that name already exists',
    });
});

test('a name used by an archived flag is refused', async () => {
    const namingService = createFakeNamingService({
        featuresReadModel: new FakeFeaturesReadModel({
            nameStatus: 'archived',
        }),
    });

    await expect(
        namingService.assertValidNewName('checkout'),
    ).rejects.toMatchObject({
        name: 'NameExistsError',
        message: 'An archived flag with that name already exists',
    });
});

test('a name used by a dynamic configuration is refused', async () => {
    const namingService = createFakeNamingService({
        dynamicConfigReadModel: new FakeDynamicConfigReadModel({
            exists: true,
        }),
    });

    await expect(
        namingService.assertValidNewName('checkout'),
    ).rejects.toMatchObject({
        name: 'NameExistsError',
        message: 'A dynamic configuration with that name already exists',
    });
});
