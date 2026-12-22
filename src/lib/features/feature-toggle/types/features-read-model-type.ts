export type FeatureNameStatus = 'active' | 'archived' | 'free';

export interface IFeaturesReadModel {
    getNameStatus(featureName: string): Promise<FeatureNameStatus>;
    featureExists(parent: string): Promise<boolean>;
    featureExistsInProject(
        featureName: string,
        projectId: string,
    ): Promise<boolean>;
    featureExistsInProjectIncludingArchived(
        featureName: string,
        projectId: string,
    ): Promise<boolean>;
    featuresInProject(
        featureA: string,
        featureB: string,
        projectId: string,
    ): Promise<boolean>;
}
