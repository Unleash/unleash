import type EventEmitter from 'events';
import NotFoundError from '../error/notfound-error.js';
import BadDataError from '../error/bad-data-error.js';
import NameExistsError from '../error/name-exists-error.js';
import {
    FOREIGN_KEY_VIOLATION,
    UNIQUE_CONSTRAINT_VIOLATION,
} from '../error/db-error.js';
import type {
    IClientApplication,
    IClientApplications,
    IClientApplicationsSearchParams,
    IClientApplicationsStore,
    IClientApplicationUsage,
    ICreateClientApplication,
} from '../types/stores/client-applications-store.js';
import type { Logger, LogProvider } from '../logger.js';
import type { Db } from './db.js';
import type { IApplicationOverview } from '../features/metrics/instance/models.js';
import { applySearchFilters } from '../features/feature-search/search-utils.js';
import type { IFlagResolver } from '../types/index.js';
import metricsHelper from '../util/metrics-helper.js';
import { DB_TIME } from '../metric-events.js';
import type { Row } from '../server-impl.js';

const COLUMNS = [
    'app_name',
    'created_at',
    'created_by',
    'updated_at',
    'description',
    'strategies',
    'url',
    'color',
    'icon',
    'seen_at',
];
const TABLE = 'client_applications';

const TABLE_USAGE = 'client_applications_usage';

const DEPRECATED_STRATEGIES = [
    'gradualRolloutRandom',
    'gradualRolloutSessionId',
    'gradualRolloutUserId',
    'userWithId',
];

type PersistedClientApplicationReadModel = Row<
    Omit<IClientApplication, 'lastSeen'> & {
        seenAt: Date;
        project: string; // project is stored in the usage table, but's legacy
    }
>;
type PersistedClientApplicationWriteModel = {
    app_name?: string;
    seen_at: Date;
    updated_at: Date;
    description?: string;
    created_by?: string;
    announced?: boolean;
    url?: string;
    color?: string;
    icon?: string;
    strategies?: string;
};
type ClientApplicationUpsertRow = PersistedClientApplicationWriteModel & {
    app_name: string;
};
type ClientApplicationUsageWriteModel = {
    app_name?: string;
    project: string;
    environment: string;
};
const mapRow: (row: PersistedClientApplicationReadModel) => IClientApplication =
    (row) => ({
        appName: row.app_name,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        description: row.description,
        strategies: row.strategies || [],
        createdBy: row.created_by,
        url: row.url,
        color: row.color,
        icon: row.icon,
        lastSeen: row.seen_at,
        announced: row.announced,
        project: row.project,
        environment: row.environment,
    });

const reduceRows = (rows: any[]): IClientApplication[] => {
    const appsObj = rows.reduce((acc, row) => {
        // extracting project and environment from usage table
        const { project, environment } = row;
        const existingApp = acc[row.app_name];

        if (existingApp) {
            const existingProject = existingApp.usage.find(
                (usage: IClientApplicationUsage) => usage.project === project,
            );

            if (existingProject) {
                existingProject.environments.push(environment);
            } else {
                existingApp.usage.push({
                    project: project,
                    environments: [environment],
                });
            }
        } else {
            acc[row.app_name] = {
                ...mapRow(row),
                usage:
                    project && environment
                        ? [
                              {
                                  project,
                                  environments: [environment],
                              },
                          ]
                        : [],
            };
        }

        return acc;
    }, Object.create(null));

    return Object.values(appsObj);
};

const remapRow = (
    input: Partial<IClientApplication>,
): PersistedClientApplicationWriteModel => {
    const temp = {
        app_name: input.appName,
        updated_at: input.updatedAt || new Date(),
        seen_at: input.lastSeen || new Date(),
        description: input.description,
        created_by: input.createdBy,
        announced: input.announced,
        url: input.url,
        color: input.color,
        icon: input.icon,
        strategies: JSON.stringify(input.strategies),
    };
    Object.keys(temp).forEach((k) => {
        if (temp[k] === undefined) {
            // not using !temp[k] to allow false and null values to get through
            delete temp[k];
        }
    });
    return temp;
};

const coalesceApplicationRows = (
    rows: PersistedClientApplicationWriteModel[],
): ClientApplicationUpsertRow[] => {
    const rowsByAppName = new Map<string, ClientApplicationUpsertRow>();

    for (const row of rows) {
        if (!row.app_name) {
            continue;
        }

        const existing = rowsByAppName.get(row.app_name);
        const winner =
            !existing || row.seen_at >= existing.seen_at ? row : existing;
        rowsByAppName.set(row.app_name, { ...winner, app_name: row.app_name });
    }

    return [...rowsByAppName.values()].sort((a, b) =>
        a.app_name.localeCompare(b.app_name),
    );
};

export default class ClientApplicationsStore
    implements IClientApplicationsStore
{
    private db: Db;

    private logger: Logger;

    private timer: Function;

    private flagResolver: IFlagResolver;

    constructor(
        db: Db,
        eventBus: EventEmitter,
        getLogger: LogProvider,
        flagResolver: IFlagResolver,
    ) {
        this.db = db;
        this.flagResolver = flagResolver;
        this.logger = getLogger('client-applications-store.ts');
        this.timer = (action: string) =>
            metricsHelper.wrapTimer(eventBus, DB_TIME, {
                store: 'client-applications',
                action,
            });
    }

    async upsert(details: Partial<IClientApplication>): Promise<void> {
        const stopTimer = this.timer('upsert');
        const row = remapRow(details);
        await this.db(TABLE).insert(row).onConflict('app_name').merge();
        const usageRows = this.remapUsageRow(details);
        await this.db(TABLE_USAGE)
            .insert(usageRows)
            .onConflict(['app_name', 'project', 'environment'])
            .merge();
        stopTimer();
    }

    async bulkUpsert(apps: Partial<IClientApplication>[]): Promise<void> {
        const stopTimer = this.timer('bulkUpsert');
        const uniqueSortedRows = coalesceApplicationRows(
            apps.map((app) => remapRow(app)),
        );
        const usageRows = apps.flatMap(this.remapUsageRow);
        const uniqueSortedUsageRows = Object.values(
            usageRows.reduce<Record<string, ClientApplicationUsageWriteModel>>(
                (acc, row) => {
                    if (row.app_name) {
                        acc[
                            `${row.app_name} ${row.project} ${row.environment}`
                        ] = row;
                    }
                    return acc;
                },
                Object.create(null),
            ),
        ).sort(
            (a, b) =>
                (a.app_name ?? '').localeCompare(b.app_name ?? '') ||
                a.project.localeCompare(b.project) ||
                a.environment.localeCompare(b.environment),
        );

        await this.db.transaction(async (transaction) => {
            await transaction(TABLE)
                .insert(uniqueSortedRows)
                .onConflict('app_name')
                .merge({
                    updated_at: transaction.raw('EXCLUDED.updated_at'),
                    seen_at: transaction.raw('EXCLUDED.seen_at'),
                });

            await transaction(TABLE_USAGE)
                .insert(uniqueSortedUsageRows)
                .onConflict(['app_name', 'project', 'environment'])
                .ignore();
        });
        stopTimer();
    }

    async exists(appName: string): Promise<boolean> {
        const stopTimer = this.timer('exists');
        const result = await this.db.raw(
            `SELECT EXISTS(SELECT 1 FROM ${TABLE} WHERE app_name = ?) AS present`,
            [appName],
        );
        const { present } = result.rows[0];
        stopTimer();
        return present;
    }

    async create(
        application: ICreateClientApplication,
    ): Promise<IClientApplication> {
        const stopTimer = this.timer('create');
        try {
            const [row] = await this.db(TABLE)
                .insert({
                    app_name: application.appName,
                    description: application.description,
                    created_by: application.createdBy,
                })
                .returning(COLUMNS);
            return mapRow(row);
        } catch (error) {
            if (error.code === UNIQUE_CONSTRAINT_VIOLATION) {
                throw new NameExistsError(
                    `An application named "${application.appName}" already exists`,
                );
            }
            throw error;
        } finally {
            stopTimer();
        }
    }

    async getAll(): Promise<IClientApplication[]> {
        const stopTimer = this.timer('getAll');
        const rows = await this.db
            .select(COLUMNS)
            .from(TABLE)
            .orderBy('app_name', 'asc');
        stopTimer();
        return rows.map(mapRow);
    }

    async getApplication(appName: string): Promise<IClientApplication> {
        const stopTimer = this.timer('getApplication');
        const row = await this.db
            .select(COLUMNS)
            .where('app_name', appName)
            .from(TABLE)
            .first();
        stopTimer();
        if (!row) {
            throw new NotFoundError(`Could not find appName=${appName}`);
        }

        return mapRow(row);
    }

    async deleteApplication(appName: string): Promise<void> {
        return this.db(TABLE).where('app_name', appName).del();
    }

    async getApplications(
        params: IClientApplicationsSearchParams,
    ): Promise<IClientApplications> {
        const stopTimer = this.timer('getApplications');
        const { limit, offset, sortOrder = 'asc', searchParams } = params;
        const validatedSortOrder =
            sortOrder === 'asc' || sortOrder === 'desc' ? sortOrder : 'asc';

        const query = this.db
            .with('applications', (qb) => {
                applySearchFilters(qb, searchParams, [
                    'client_applications.app_name',
                ]);
                qb.select([
                    ...COLUMNS.map((column) => `${TABLE}.${column}`),
                    'project',
                    'environment',
                    this.db.raw(
                        `DENSE_RANK() OVER (ORDER BY client_applications.app_name ${validatedSortOrder}) AS rank`,
                    ),
                ])
                    .from(TABLE)
                    .leftJoin(
                        TABLE_USAGE,
                        `${TABLE_USAGE}.app_name`,
                        `${TABLE}.app_name`,
                    );
            })
            .with(
                'final_ranks',
                this.db.raw(
                    'select row_number() over (order by min(rank)) as final_rank from applications group by app_name',
                ),
            )
            .with(
                'total',
                this.db.raw('select count(*) as total from final_ranks'),
            )
            .select('*')
            .from('applications')
            .joinRaw('CROSS JOIN total')
            .whereBetween('rank', [offset + 1, offset + limit]);

        const rows = await query;
        stopTimer();

        if (rows.length !== 0) {
            const applications = reduceRows(rows);
            return {
                applications,
                total: Number(rows[0].total) || 0,
            };
        }

        return {
            applications: [],
            total: 0,
        };
    }

    async getUnannounced(): Promise<IClientApplication[]> {
        const stopTimer = this.timer('getUnannounced');
        const rows = await this.db(TABLE)
            .select(COLUMNS)
            .where('announced', false);
        stopTimer();
        return rows.map(mapRow);
    }

    /** *
     * Updates all rows that have announced = false to announced =true and returns the rows altered
     * @return {[app]} - Apps that hadn't been announced
     */
    async setUnannouncedToAnnounced(): Promise<IClientApplication[]> {
        const stopTimer = this.timer('setUnannouncedToAnnounced');
        const rows = await this.db(TABLE)
            .update({ announced: true })
            .where('announced', false)
            .whereNotNull('announced')
            .returning(COLUMNS);
        stopTimer();
        return rows.map(mapRow);
    }

    async delete(key: string): Promise<void> {
        const stopTimer = this.timer('delete');
        await this.db(TABLE)
            .where('app_name', key)
            .del()
            .catch((error) => {
                // PostgreSQL 18+ reports ON DELETE RESTRICT as 23001;
                // older versions report a foreign-key violation instead.
                if (
                    error.code === FOREIGN_KEY_VIOLATION ||
                    error.code === '23001'
                ) {
                    throw new BadDataError(
                        'Application cannot be deleted while it is in use',
                    );
                }
                throw error;
            });
        stopTimer();
    }

    async deleteAll(): Promise<void> {
        const stopTimer = this.timer('deleteAll');
        await this.db(TABLE).del();
        stopTimer();
    }

    destroy(): void {}

    async get(appName: string): Promise<IClientApplication> {
        const stopTimer = this.timer('get');
        const row = await this.db
            .select(COLUMNS)
            .where('app_name', appName)
            .from(TABLE)
            .first();
        stopTimer();
        if (!row) {
            throw new NotFoundError(`Could not find appName=${appName}`);
        }

        return mapRow(row);
    }

    async getApplicationOverview(
        appName: string,
    ): Promise<IApplicationOverview> {
        const stopTimer = this.timer('getApplicationOverview');
        const query = this.db
            .with('metrics', (qb) => {
                qb.select([
                    'cme.app_name',
                    'cme.environment',
                    'f.project',
                    this.db.raw(
                        'array_agg(DISTINCT cme.feature_name) as features',
                    ),
                ])
                    .from('client_metrics_env as cme')
                    .where('cme.app_name', appName)
                    .leftJoin('features as f', 'f.name', 'cme.feature_name')
                    .groupBy('cme.app_name', 'cme.environment', 'f.project');
            })
            .with('instances', (qb) => {
                qb.select([
                    'ci.app_name',
                    'ci.environment',
                    this.db.raw(
                        'COUNT(DISTINCT ci.instance_id) as unique_instance_count',
                    ),
                    this.db.raw(
                        'ARRAY_AGG(DISTINCT ci.sdk_version) FILTER (WHERE ci.sdk_version IS NOT NULL) as sdk_versions',
                    ),
                    this.db.raw('MAX(ci.last_seen) as latest_last_seen'),
                    this.db.raw(
                        "ARRAY_AGG(DISTINCT ci.sdk_version) FILTER (WHERE ci.sdk_type = 'frontend' AND ci.sdk_version IS NOT NULL) as frontend_sdks",
                    ),
                    this.db.raw(
                        "ARRAY_AGG(DISTINCT ci.sdk_version) FILTER (WHERE ci.sdk_type = 'backend' AND ci.sdk_version IS NOT NULL) as backend_sdks",
                    ),
                ])
                    .from('client_instances as ci')
                    .where('ci.app_name', appName)
                    .whereRaw("ci.last_seen >= NOW() - INTERVAL '24 hours'")
                    .groupBy('ci.app_name', 'ci.environment');
            })
            .with('activity', (qb) => {
                qb.select('*')
                    .from('metrics')
                    .fullOuterJoin('instances', function () {
                        this.using(['app_name', 'environment']);
                    });
            })
            .select([
                'a.project',
                'a.environment',
                'a.features',
                'a.unique_instance_count',
                'a.sdk_versions',
                'a.backend_sdks',
                'a.frontend_sdks',
                'a.latest_last_seen',
                'ca.strategies',
            ])
            .from('client_applications as ca')
            .leftJoin('activity as a', 'a.app_name', 'ca.app_name')
            .orderBy('a.environment', 'asc');
        const rows = await query;
        stopTimer();
        if (!rows.length) {
            throw new NotFoundError(`Could not find appName=${appName}`);
        }
        const existingStrategies: string[] = await this.db
            .select('name')
            .from('strategies')
            .pluck('name');
        return this.mapApplicationOverviewData(rows, existingStrategies);
    }

    mapApplicationOverviewData(
        rows: any[],
        existingStrategies: string[],
    ): IApplicationOverview {
        const featureCount = new Set(rows.flatMap((row) => row.features ?? []))
            .size;
        const missingStrategies: Set<string> = new Set();

        const environments = rows.reduce((acc, row) => {
            const {
                environment,
                unique_instance_count,
                sdk_versions,
                frontend_sdks,
                backend_sdks,
                latest_last_seen,
                project,
                features,
                strategies,
            } = row;

            if (!environment) return acc;

            strategies?.forEach((strategy) => {
                if (
                    !DEPRECATED_STRATEGIES.includes(strategy) &&
                    !existingStrategies.includes(strategy)
                ) {
                    missingStrategies.add(strategy);
                }
            });

            const featuresNotMappedToProject = !project;

            let env = acc.find((e) => e.name === environment);
            if (!env) {
                env = {
                    name: environment,
                    instanceCount: Number(unique_instance_count),
                    sdks: sdk_versions || [],
                    frontendSdks: frontend_sdks || [],
                    backendSdks: backend_sdks || [],
                    lastSeen: latest_last_seen,
                    issues: {
                        missingFeatures: featuresNotMappedToProject
                            ? (features ?? [])
                            : [],
                    },
                };
                acc.push(env);
            } else {
                if (featuresNotMappedToProject) {
                    env.issues.missingFeatures = features;
                }
            }

            return acc;
        }, []);
        environments.forEach((env) => {
            env.sdks.sort();
        });

        return {
            projects: [
                ...new Set(
                    rows
                        .filter((row) => row.project != null)
                        .map((row) => row.project),
                ),
            ],
            featureCount,
            environments,
            issues: {
                missingStrategies: [...missingStrategies],
            },
        };
    }

    private remapUsageRow(
        input: Partial<IClientApplication>,
    ): ClientApplicationUsageWriteModel[] {
        if (!input.projects || input.projects.length === 0) {
            return [
                {
                    app_name: input.appName,
                    project: '*',
                    environment: input.environment || '*',
                },
            ];
        } else {
            return input.projects.map((project) => ({
                app_name: input.appName,
                project: project,
                environment: input.environment || '*',
            }));
        }
    }

    async removeInactiveApplications(): Promise<number> {
        const stopTimer = this.timer('removeInactiveApplications');
        const rows = await this.db(TABLE)
            .whereRaw("seen_at < now() - interval '30 days'")
            .whereNotExists(
                this.db('api_tokens_v2')
                    .select(1)
                    .whereRaw(
                        'api_tokens_v2.application = client_applications.app_name',
                    ),
            )
            .del();
        stopTimer();
        if (rows > 0) {
            this.logger.debug(`Deleted ${rows} applications`);
        }

        return rows;
    }
}
