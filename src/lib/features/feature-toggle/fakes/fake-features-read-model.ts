import type {
    FeatureNameStatus,
    IFeaturesReadModel,
} from '../types/features-read-model-type.js';

export class FakeFeaturesReadModel implements IFeaturesReadModel {
    private nameStatusValue: FeatureNameStatus;
    private existsValue: boolean;
    private existsInProjectValue: boolean;
    private inProjectValue: boolean;

    constructor({
        nameStatus = 'free',
        featureExists = false,
        featureExistsInProject = true,
        featuresInProject = true,
    }: {
        nameStatus?: FeatureNameStatus;
        featureExists?: boolean;
        featureExistsInProject?: boolean;
        featuresInProject?: boolean;
    } = {}) {
        this.nameStatusValue = nameStatus;
        this.existsValue = featureExists;
        this.existsInProjectValue = featureExistsInProject;
        this.inProjectValue = featuresInProject;
    }

    setFeatureExistsInProject(featureExistsInProject: boolean): void {
        this.existsInProjectValue = featureExistsInProject;
    }

    getNameStatus(): Promise<FeatureNameStatus> {
        return Promise.resolve(this.nameStatusValue);
    }

    featureExists(): Promise<boolean> {
        return Promise.resolve(this.existsValue);
    }

    featureExistsInProject(
        _featureName: string,
        _projectId: string,
    ): Promise<boolean> {
        return Promise.resolve(this.existsInProjectValue);
    }

    featureExistsInProjectIncludingArchived(
        _featureName: string,
        _projectId: string,
    ): Promise<boolean> {
        return Promise.resolve(this.existsInProjectValue);
    }

    featuresInProject(
        _featureA: string,
        _featureB: string,
        _projectId: string,
    ): Promise<boolean> {
        return Promise.resolve(this.inProjectValue);
    }
}
