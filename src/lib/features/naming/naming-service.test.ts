import FakeProjectStore from '../../../test/fixtures/fake-project-store.js';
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
    return createFakeNamingService(projectStore);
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
        get: async () => {
            throw readFailure;
        },
    });

    await expect(
        namingService.assertNameMatchesProjectPattern(
            'other-feature',
            'pattern-validation',
        ),
    ).rejects.toBe(readFailure);
});
