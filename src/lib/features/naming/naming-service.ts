import NotFoundError from '../../error/notfound-error.js';
import PatternError from '../../error/pattern-error.js';
import type { IFeatureNaming } from '../../types/index.js';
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

export class NamingService {
    private projectStore: Pick<IProjectStore, 'get'>;

    constructor({
        projectStore,
    }: { projectStore: Pick<IProjectStore, 'get'> }) {
        this.projectStore = projectStore;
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
