import type { Db } from '../../../db/db.js';
import { applySearchFilters } from '../../feature-search/search-utils.js';
import type { ProjectAccess } from '../../private-project/privateProjectStore.js';
import type {
    ApplicationFlag,
    ApplicationFlagsQuery,
    IApplicationFlagsReadModel,
} from './application-flags-read-model.type.js';

const SORT: Record<string, string> = {
    name: 'name',
    total: 'yes + no',
    lastSeenAt: 'last_reported_at',
};

export class ApplicationFlagsReadModel implements IApplicationFlagsReadModel {
    private db: Db;

    constructor(db: Db) {
        this.db = db;
    }

    // the flags one application evaluated in the last 24 hours, with their
    // enabled and disabled counts. Flags that no longer exist are left out.
    async getApplicationFlags(
        appName: string,
        accessibleProjects: ProjectAccess,
        {
            environment,
            searchParams,
            sortBy = '',
            sortOrder,
            limit,
            offset,
        }: ApplicationFlagsQuery,
    ): Promise<{ flags: ApplicationFlag[]; total: number }> {
        const usage = this.db('client_metrics_env')
            .select('feature_name')
            .sum({ yes: 'yes', no: 'no' })
            .max({ last_reported_at: 'timestamp' })
            .where('app_name', appName)
            .whereRaw("timestamp >= NOW() - INTERVAL '24 hours'")
            .groupBy('feature_name');
        if (environment) {
            usage.where('environment', environment);
        }

        const flags = this.db
            .from(usage.as('usage'))
            .join('features', 'features.name', 'usage.feature_name')
            .select(
                'features.name',
                'features.project',
                'features.stale',
                'features.archived_at',
                'usage.yes',
                'usage.no',
                'usage.last_reported_at',
            );
        applySearchFilters(flags, searchParams, ['features.name']);
        if (accessibleProjects.mode === 'limited') {
            flags.whereIn('features.project', accessibleProjects.projects);
        }

        // the order is raw SQL, so it is built only from text written here,
        // never from what the caller sent
        const column = Object.hasOwn(SORT, sortBy) ? SORT[sortBy] : SORT.name;
        const direction = sortOrder === 'desc' ? 'desc' : 'asc';
        const order = `${column} ${direction}, name`;
        // the count is joined to the page, so a page past the end still comes
        // back as one row that carries the total
        const rows = await this.db
            .with('flags', flags)
            .select('page.*', 'count.total')
            .from(this.db('flags').count('* as total').as('count'))
            .leftJoin(
                this.db('flags')
                    .orderByRaw(order)
                    .limit(limit)
                    .offset(offset)
                    .as('page'),
                this.db.raw('TRUE'),
            )
            .orderByRaw(order);

        return {
            flags: rows
                .filter((row) => row.name)
                .map((row) => ({
                    name: row.name,
                    project: row.project,
                    yes: Number(row.yes),
                    no: Number(row.no),
                    lastSeenAt: row.last_reported_at,
                    archived: Boolean(row.archived_at),
                    stale: Boolean(row.stale),
                })),
            total: Number(rows[0].total),
        };
    }
}
