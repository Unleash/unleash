import {
    type ClientSdkUsage,
    type ClientSdkUsageScope,
    type IClientSdkUsageStore,
    scopeKeyOf,
} from './client-sdk-usage-store.js';

const keyOf = ({ lastSeen, ...key }: ClientSdkUsage) =>
    JSON.stringify({ ...key, tokenProjects: [...key.tokenProjects].sort() });

export class FakeClientSdkUsageStore implements IClientSdkUsageStore {
    private rows = new Map<string, ClientSdkUsage>();

    async upsert(usage: ClientSdkUsage[]): Promise<void> {
        for (const entry of usage) {
            const existing = this.rows.get(keyOf(entry));
            if (!existing || existing.lastSeen < entry.lastSeen) {
                this.rows.set(keyOf(entry), entry);
            }
        }
    }

    async deleteNotSeenSince(date: Date): Promise<void> {
        for (const [key, entry] of this.rows) {
            if (entry.lastSeen < date) this.rows.delete(key);
        }
    }

    async getAll(): Promise<ClientSdkUsage[]> {
        return [...this.rows.values()];
    }

    async getAppNamesByScope(
        scopes: ClientSdkUsageScope[],
    ): Promise<Map<string, string[]>> {
        const appNamesByScope = new Map<string, string[]>();
        for (const scope of scopes) {
            const appNames = [...this.rows.values()]
                .filter((entry) => scopeKeyOf(entry) === scopeKeyOf(scope))
                .map((entry) => entry.appName);
            appNamesByScope.set(scopeKeyOf(scope), [...new Set(appNames)]);
        }
        return appNamesByScope;
    }
}
