import NameExistsError from '../../error/name-exists-error.js';
import NotFoundError from '../../error/notfound-error.js';
import PatternError from '../../error/pattern-error.js';
import { featureNameSchema } from '../../schema/feature-schema.js';
import type { IFeatureNaming } from '../../types/index.js';
import type { IDynamicConfigReadModel } from '../dynamic-config/dynamic-config-read-model-type.js';
import type { IFeaturesReadModel } from '../feature-toggle/types/features-read-model-type.js';
import type { IProjectStore } from '../project/project-store-type.js';
import { checkNamesAgainstPattern } from './naming-validation.js';

export type NamingPatternCheckResult =
    | {
          state: 'valid';
      }
    | {
          state: 'invalid';
          invalidNames: Set<string>;
          featureNaming: IFeatureNaming;
      };

export interface NamingDependencies {
    projectStore: Pick<IProjectStore, 'get'>;
    featuresReadModel: Pick<IFeaturesReadModel, 'getNameStatus'>;
    dynamicConfigReadModel: IDynamicConfigReadModel;
}

export class NamingService {
    private projectStore: Pick<IProjectStore, 'get'>;

    private featuresReadModel: Pick<IFeaturesReadModel, 'getNameStatus'>;

    private dynamicConfigReadModel: IDynamicConfigReadModel;

    constructor({
        projectStore,
        featuresReadModel,
        dynamicConfigReadModel,
    }: NamingDependencies) {
        this.projectStore = projectStore;
        this.featuresReadModel = featuresReadModel;
        this.dynamicConfigReadModel = dynamicConfigReadModel;
    }

    async assertValidNewName(name: string): Promise<void> {
        await featureNameSchema.validateAsync({ name });
        await this.assertNameIsAvailable(name);
    }

    async checkNamesAgainstProjectPattern(
        names: string[],
        projectId: string,
    ): Promise<NamingPatternCheckResult> {
        const featureNaming = await this.getProjectNaming(projectId);
        const result = checkNamesAgainstPattern(names, featureNaming?.pattern);
        if (featureNaming && result.state === 'invalid') {
            return { ...result, featureNaming };
        }
        return { state: 'valid' };
    }

    async assertNameMatchesProjectPattern(
        name: string,
        projectId?: string,
    ): Promise<void> {
        if (!projectId) {
            return;
        }
        const result = await this.checkNamesAgainstProjectPattern(
            [name],
            projectId,
        );
        if (result.state === 'invalid') {
            const { pattern, example, description } = result.featureNaming;
            const error = `The name "${name}" does not match the project's naming pattern: "${pattern}".`;
            const exampleText = example
                ? ` Here's an example of a name that does match the pattern: "${example}"."`
                : '';
            const descriptionText = description
                ? ` The pattern's description is: "${description}"`
                : '';
            throw new PatternError(`${error}${exampleText}${descriptionText}`, [
                `The name does not match the pattern.`,
            ]);
        }
    }

    private async assertNameIsAvailable(name: string): Promise<void> {
        const status = await this.featuresReadModel.getNameStatus(name);
        if (status !== 'free') {
            throw new NameExistsError(
                status === 'archived'
                    ? 'An archived flag with that name already exists'
                    : 'A flag with that name already exists',
            );
        }
        if (await this.dynamicConfigReadModel.existsByName(name)) {
            throw new NameExistsError(
                'A dynamic configuration with that name already exists',
            );
        }
    }

    private async getProjectNaming(
        projectId: string,
    ): Promise<IFeatureNaming | undefined> {
        try {
            const project = await this.projectStore.get(projectId);
            return project?.featureNaming;
        } catch (error) {
            if (error instanceof NotFoundError) {
                return undefined;
            }
            throw error;
        }
    }
}
