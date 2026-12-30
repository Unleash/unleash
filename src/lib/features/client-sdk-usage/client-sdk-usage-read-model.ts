import type EventEmitter from 'events';
import type { Db } from '../../db/db.js';
import { DB_TIME } from '../../metric-events.js';
import metricsHelper from '../../util/metrics-helper.js';

export type RecordedApplication = {
    appName: string;
    sdkName: string;
    sdkVersion: string;
    specVersion: string;
    edgeSpecVersion: string;
    lastSeen: Date;
};

export interface IClientSdkUsageReadModel {
    getApplications(
        environment: string,
        project: string,
    ): Promise<RecordedApplication[]>;
}

export class ClientSdkUsageReadModel implements IClientSdkUsageReadModel {
    private db: Db;

    private timer: Function;

    constructor(db: Db, eventBus: EventEmitter) {
        this.db = db;
        this.timer = (action: string) =>
            metricsHelper.wrapTimer(eventBus, DB_TIME, {
                store: 'client-sdk-usage-read-model',
                action,
            });
    }

    async getApplications(
        environment: string,
        project: string,
    ): Promise<RecordedApplication[]> {
        const applicationColumns = [
            'app_name',
            'sdk_name',
            'sdk_version',
            'spec_version',
            'edge_spec_version',
        ];
        const stopTimer = this.timer('getApplications');
        try {
            const rows = await this.db('client_sdk_usage')
                .select(applicationColumns)
                .max('last_seen as last_seen')
                .where('environment', environment)
                .andWhere((query) =>
                    query
                        .whereRaw('token_projects @> ARRAY[?]::text[]', [
                            project,
                        ])
                        .orWhereRaw(`token_projects = '{*}'`),
                )
                .groupBy(applicationColumns)
                .orderBy('app_name');
            return rows.map((row) => ({
                appName: row.app_name,
                sdkName: row.sdk_name,
                sdkVersion: row.sdk_version,
                specVersion: row.spec_version,
                edgeSpecVersion: row.edge_spec_version,
                lastSeen: row.last_seen,
            }));
        } finally {
            stopTimer();
        }
    }
}
