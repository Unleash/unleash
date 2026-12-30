import type {
    IClientSdkUsageReadModel,
    RecordedApplication,
} from './client-sdk-usage-read-model.js';

export class FakeClientSdkUsageReadModel implements IClientSdkUsageReadModel {
    async getApplications(): Promise<RecordedApplication[]> {
        return [];
    }
}
