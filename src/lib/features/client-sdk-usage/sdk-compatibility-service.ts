import type { IUnleashServices } from '../../services/index.js';
import type { IUnleashStores } from '../../types/index.js';
import type { ClientFeatureToggleService } from '../client-feature-toggles/client-feature-toggle-service.js';
import type {
    IClientSdkUsageReadModel,
    RecordedApplication,
} from './client-sdk-usage-read-model.js';
import {
    type FlagCapability,
    detectFlagCapabilities,
} from './flag-capabilities.js';
import {
    checkSdkCompatibility,
    type SdkCompatibility,
} from './sdk-compatibility.js';

export type EnvironmentSdkCompatibility =
    SdkCompatibility<RecordedApplication> & {
        environment: string;
        capabilities: FlagCapability[];
    };

export class SdkCompatibilityService {
    private clientSdkUsageReadModel: IClientSdkUsageReadModel;

    private featureEnvironmentStore: IUnleashStores['featureEnvironmentStore'];

    private featureToggleStore: IUnleashStores['featureToggleStore'];

    private clientFeatureToggleService: ClientFeatureToggleService;

    constructor(
        {
            clientSdkUsageReadModel,
            featureEnvironmentStore,
            featureToggleStore,
        }: Pick<
            IUnleashStores,
            | 'clientSdkUsageReadModel'
            | 'featureEnvironmentStore'
            | 'featureToggleStore'
        >,
        {
            clientFeatureToggleService,
        }: Pick<IUnleashServices, 'clientFeatureToggleService'>,
    ) {
        this.clientSdkUsageReadModel = clientSdkUsageReadModel;
        this.featureEnvironmentStore = featureEnvironmentStore;
        this.featureToggleStore = featureToggleStore;
        this.clientFeatureToggleService = clientFeatureToggleService;
    }

    async getCompatibilityForFeature(
        featureName: string,
        project: string,
    ): Promise<EnvironmentSdkCompatibility[] | undefined> {
        const featureProject =
            await this.featureToggleStore.getProjectId(featureName);
        if (featureProject !== project) return undefined;

        const featureEnvironments =
            await this.featureEnvironmentStore.getEnvironmentsForFeature(
                featureName,
            );
        const compatibilityByEnvironment = await Promise.all(
            featureEnvironments.map(({ environment }) =>
                this.getCompatibilityForFeatureEnvironment(
                    featureName,
                    project,
                    environment,
                ),
            ),
        );
        return compatibilityByEnvironment.filter(
            (compatibility): compatibility is EnvironmentSdkCompatibility =>
                compatibility !== undefined,
        );
    }

    private async getCompatibilityForFeatureEnvironment(
        featureName: string,
        project: string,
        environment: string,
    ): Promise<EnvironmentSdkCompatibility | undefined> {
        const flags = await this.clientFeatureToggleService.getClientFeatures({
            project: [project],
            environment,
            namePrefix: featureName,
            inlineSegmentConstraints: true,
        });
        const flag = flags.find((candidate) => candidate.name === featureName);
        if (!flag) return undefined;

        const capabilities = detectFlagCapabilities(flag, []);
        const applications = await this.clientSdkUsageReadModel.getApplications(
            environment,
            project,
        );
        return {
            environment,
            capabilities,
            ...checkSdkCompatibility(capabilities, applications),
        };
    }
}
