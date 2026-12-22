import type { Db } from '../../db/db.js';
import type {
    FeatureNameStatus,
    IFeaturesReadModel,
} from './types/features-read-model-type.js';

export class FeaturesReadModel implements IFeaturesReadModel {
    private db: Db;

    constructor(db: Db) {
        this.db = db;
    }

    async getNameStatus(featureName: string): Promise<FeatureNameStatus> {
        const row = await this.db('features')
            .where('name', featureName)
            .first('archived_at');

        if (!row) {
            return 'free';
        }
        return row.archived_at === null ? 'active' : 'archived';
    }

    async featureExists(name: string): Promise<boolean> {
        const rows = await this.db('features')
            .where('name', name)
            .andWhere('archived_at', null)
            .select('name');

        return rows.length > 0;
    }

    async featureExistsInProject(
        featureName: string,
        projectId: string,
    ): Promise<boolean> {
        const rows = await this.db('features')
            .where('name', featureName)
            .andWhere('project', projectId)
            .andWhere('archived_at', null)
            .select('name');

        return rows.length > 0;
    }

    async featureExistsInProjectIncludingArchived(
        featureName: string,
        projectId: string,
    ): Promise<boolean> {
        const rows = await this.db('features')
            .where('features.name', featureName)
            .andWhere('features.project', projectId)
            .select('features.name');

        return rows.length > 0;
    }

    async featuresInProject(
        featureA: string,
        featureB: string,
        projectId: string,
    ): Promise<boolean> {
        const rows = await this.db('features')
            .whereIn('name', [featureA, featureB])
            .andWhere('project', projectId)
            .select('name');
        return rows.length === 2;
    }
}
