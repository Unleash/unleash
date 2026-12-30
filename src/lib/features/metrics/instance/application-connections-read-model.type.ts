export interface IApplicationConnectionsReadModel {
    getConnectedEnvironments(
        appNames: string[],
    ): Promise<Map<string, string[]>>;
}
