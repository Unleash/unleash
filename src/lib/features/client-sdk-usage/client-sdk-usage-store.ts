import { createHash } from 'node:crypto';
import type { Db } from '../../db/db.js';

const TABLE = 'client_sdk_usage';
const KEY_COLUMNS = [
    'environment',
    'token_projects_hash',
    'app_name',
    'sdk_name',
    'sdk_version',
    'spec_version',
    'edge_spec_version',
];
const MAX_INSERT_BATCH_SIZE = 1000;

export const compareKeys = (first: string, second: string): number =>
    first < second ? -1 : first > second ? 1 : 0;

export type ClientSdkUsage = {
    environment: string;
    tokenProjects: string[];
    appName: string;
    sdkName: string;
    sdkVersion: string;
    specVersion: string;
    edgeSpecVersion: string;
    lastSeen: Date;
};

export interface IClientSdkUsageStore {
    upsert(usage: ClientSdkUsage[]): Promise<void>;
    deleteNotSeenSince(date: Date): Promise<void>;
    getAll(): Promise<ClientSdkUsage[]>;
}

export class ClientSdkUsageStore implements IClientSdkUsageStore {
    private db: Db;

    constructor(db: Db) {
        this.db = db;
    }

    async upsert(usage: ClientSdkUsage[]): Promise<void> {
        const rows = usage.map((entry) => {
            const tokenProjects = [...entry.tokenProjects].sort();
            return {
                environment: entry.environment,
                token_projects: tokenProjects,
                token_projects_hash: createHash('sha256')
                    .update(JSON.stringify(tokenProjects))
                    .digest('hex'),
                app_name: entry.appName,
                sdk_name: entry.sdkName,
                sdk_version: entry.sdkVersion,
                spec_version: entry.specVersion,
                edge_spec_version: entry.edgeSpecVersion,
                last_seen: entry.lastSeen,
            };
        });
        const keyOf = (row: (typeof rows)[number]) =>
            JSON.stringify(KEY_COLUMNS.map((column) => row[column]));
        const latestByKey = new Map<string, (typeof rows)[number]>();
        for (const row of rows) {
            const existing = latestByKey.get(keyOf(row));
            if (!existing || row.last_seen > existing.last_seen) {
                latestByKey.set(keyOf(row), row);
            }
        }
        const uniqueRows = [...latestByKey.values()];
        // Pods flushing overlapping keys lock rows in the same order, so they can't deadlock.
        uniqueRows.sort((first, second) =>
            compareKeys(keyOf(first), keyOf(second)),
        );
        for (
            let start = 0;
            start < uniqueRows.length;
            start += MAX_INSERT_BATCH_SIZE
        ) {
            await this.db(TABLE)
                .insert(uniqueRows.slice(start, start + MAX_INSERT_BATCH_SIZE))
                .onConflict(KEY_COLUMNS)
                .merge({
                    last_seen: this.db.raw(
                        `GREATEST(${TABLE}.last_seen, excluded.last_seen)`,
                    ),
                });
        }
    }

    async deleteNotSeenSince(date: Date): Promise<void> {
        await this.db(TABLE).where('last_seen', '<', date).del();
    }

    async getAll(): Promise<ClientSdkUsage[]> {
        const rows = await this.db(TABLE).select('*');
        return rows.map((row) => ({
            environment: row.environment,
            tokenProjects: row.token_projects,
            appName: row.app_name,
            sdkName: row.sdk_name,
            sdkVersion: row.sdk_version,
            specVersion: row.spec_version,
            edgeSpecVersion: row.edge_spec_version,
            lastSeen: row.last_seen,
        }));
    }
}
