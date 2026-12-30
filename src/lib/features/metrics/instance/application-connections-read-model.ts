import type { Db } from '../../../db/db.js';
import type { IApplicationConnectionsReadModel } from './application-connections-read-model.type.js';

const INSTANCES = 'client_instances';
const METRICS = 'client_metrics_env';

export class ApplicationConnectionsReadModel
    implements IApplicationConnectionsReadModel
{
    private db: Db;

    constructor(db: Db) {
        this.db = db;
    }

    async getConnectedEnvironments(
        appNames: string[],
    ): Promise<Map<string, string[]>> {
        const rows = await this.db(INSTANCES)
            .select(`${INSTANCES}.app_name`, `${INSTANCES}.environment`)
            .whereIn(`${INSTANCES}.app_name`, appNames)
            .whereRaw(`${INSTANCES}.last_seen >= NOW() - INTERVAL '24 hours'`)
            .union((qb) => {
                qb.select(`${METRICS}.app_name`, `${METRICS}.environment`)
                    .from(METRICS)
                    .whereIn(`${METRICS}.app_name`, appNames);
            })
            .orderBy('environment');

        const connected = new Map<string, string[]>();
        for (const row of rows) {
            connected.set(row.app_name, [
                ...(connected.get(row.app_name) ?? []),
                row.environment,
            ]);
        }
        return connected;
    }
}
