import type { IApplicationConnectionsReadModel } from './application-connections-read-model.type.js';

export class FakeApplicationConnectionsReadModel
    implements IApplicationConnectionsReadModel
{
    async getConnectedEnvironments(
        _appNames: string[],
    ): Promise<Map<string, string[]>> {
        return new Map();
    }
}
