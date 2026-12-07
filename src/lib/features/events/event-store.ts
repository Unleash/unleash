import {
    API_TOKEN_CREATED,
    API_TOKEN_DELETED,
    API_TOKEN_UPDATED,
    FEATURE_IMPORT,
    FEATURE_FAVORITED,
    FEATURE_UNFAVORITED,
    FEATURE_LINK_ADDED,
    FEATURE_LINK_UPDATED,
    FEATURE_LINK_REMOVED,
    FEATURE_PAYLOAD_SCHEMA_UPDATED,
    FEATURE_PAYLOAD_SCHEMA_DELETED,
    FEATURE_PROJECT_CHANGE,
    FEATURE_POTENTIALLY_STALE_ON,
    FEATURE_COMPLETED,
    FEATURE_UNCOMPLETED,
    FEATURE_STALE_ON,
    FEATURE_STALE_OFF,
    FEATURES_IMPORTED,
    type AuthMethod,
    type IBaseEvent,
    type IEvent,
    type IEventType,
    IMPACT_METRIC_CREATED,
    IMPACT_METRIC_UPDATED,
    IMPACT_METRIC_DELETED,
    SEGMENT_CREATED,
    SEGMENT_DELETED,
    SEGMENT_UPDATED,
} from '../../events/index.js';
import type { Logger, LogProvider } from '../../logger.js';
import type {
    IEventSearchParams,
    IEventStore,
} from '../../types/stores/event-store.js';
import { ALL_ENVS, sharedEventEmitter } from '../../util/index.js';
import type { Db } from '../../db/db.js';
import type { Knex } from 'knex';
import type EventEmitter from 'node:events';
import {
    ADMIN_TOKEN_USER,
    SYSTEM_USER,
    SYSTEM_USER_ID,
} from '../../types/index.js';
import type { ProjectActivitySchema } from '../../openapi/index.js';
import type { IQueryParam } from '../feature-toggle/types/feature-toggle-strategies-store-type.js';
import { applyGenericQueryParams } from '../feature-search/search-utils.js';
import type { ITag } from '../../tags/index.js';
import metricsHelper from '../../util/metrics-helper.js';
import {
    DB_TIME,
    EVENT_STORE_WRITE,
    emitMetricEvent,
} from '../../metric-events.js';
import type { EnvironmentVisibleRevisionState } from '../client-feature-toggles/delta/client-feature-toggle-delta.js';
import { sanitizeUserAgent } from '../../util/sanitize-user-agent.js';

const EVENT_COLUMNS = [
    'id',
    'type',
    'created_by',
    'created_at',
    'created_by_user_id',
    'data',
    'pre_data',
    'tags',
    'feature_name',
    'project',
    'environment',
    'group_type',
    'group_id',
    'auth_method',
] as const;

export type IQueryOperations =
    | IWhereOperation
    | IBeforeDateOperation
    | IBetweenDatesOperation
    | IForFeaturesOperation;

interface IWhereOperation {
    op: 'where';
    parameters: {
        [key: string]: string;
    };
}

interface IBeforeDateOperation {
    op: 'beforeDate';
    parameters: {
        dateAccessor: string;
        date: string;
    };
}

interface IBetweenDatesOperation {
    op: 'betweenDate';
    parameters: {
        dateAccessor: string;
        range: string[];
    };
}

interface IForFeaturesOperation {
    op: 'forFeatures';
    parameters: IForFeaturesParams;
}

interface IForFeaturesParams {
    type: string;
    projectId: string;
    environments: string[];
    features: string[];
}

export interface IEventTable {
    id: number;
    type: string;
    created_by: string;
    created_at: Date;
    created_by_user_id: number;
    data?: any;
    pre_data?: any;
    feature_name?: string;
    project?: string;
    environment?: string;
    tags: ITag[];
    ip?: string;
    user_agent?: string;
    auth_method: AuthMethod | null;
    auth_token_id: string | null;
    group_type: string | null;
    group_id: string | null;
}

const TABLE = 'events';

export class EventStore implements IEventStore {
    private db: Db;

    private eventBus: EventEmitter;

    // only one shared event emitter should exist across all event store instances
    private eventEmitter: EventEmitter = sharedEventEmitter;

    private logger: Logger;

    private metricTimer: Function;

    // a new DB has to be injected per transaction
    constructor(db: Db, eventBus: EventEmitter, getLogger: LogProvider) {
        this.db = db;
        this.eventBus = eventBus;
        this.logger = getLogger('event-store');
        this.metricTimer = (action) =>
            metricsHelper.wrapTimer(eventBus, DB_TIME, {
                store: 'event',
                action,
            });
    }

    private countWrites(events: IBaseEvent[]): void {
        const transaction = this.db.isTransaction ? 'inside' : 'outside';
        for (const { type } of events) {
            emitMetricEvent(this.eventBus, EVENT_STORE_WRITE, {
                type,
                transaction,
            });
        }
    }

    /**
     * Inside a transaction a failed write is rethrown, since the change around it rolls back.
     */
    async store(event: IBaseEvent): Promise<void> {
        const stopTimer = this.metricTimer('store');
        this.countWrites([event]);
        try {
            await this.db(TABLE)
                .insert(this.eventToDbRow(event))
                .returning(EVENT_COLUMNS);
        } catch (error: unknown) {
            if (this.db.isTransaction) {
                throw error;
            }
            this.logger.warn(`Failed to store "${event.type}" event: ${error}`);
        } finally {
            stopTimer();
        }
    }

    async count(): Promise<number> {
        const stopTimer = this.metricTimer('count');
        const count = await this.db(TABLE)
            .count<Record<string, number>>()
            .first();
        stopTimer();
        if (!count) {
            return 0;
        }
        if (typeof count.count === 'string') {
            return Number.parseInt(count.count, 10);
        } else {
            return count.count;
        }
    }

    async searchEventsCount(
        queryParams: IQueryParam[],
        query?: IEventSearchParams['query'],
    ): Promise<number> {
        const stopTimer = this.metricTimer('searchEventsCount');
        const searchQuery = this.buildSearchQuery(queryParams, query);
        const count = await searchQuery.count().first();
        stopTimer();
        if (!count) {
            return 0;
        }
        if (typeof count.count === 'string') {
            return Number.parseInt(count.count, 10);
        } else {
            return count.count;
        }
    }

    /**
     * Logs and swallows write failures outside a transaction.
     */
    async batchStore(events: IBaseEvent[]): Promise<void> {
        try {
            await this.batchStoreOrThrow(events);
        } catch (error: unknown) {
            if (this.db.isTransaction) {
                throw error;
            }
            this.logger.warn(
                `Failed to store ${events.length} events: ${[
                    ...new Set(events.map((event) => event.type)),
                ].join(', ')}`,
                error,
            );
        }
    }

    /**
     * Same batchStoreOrThrow(), but failures propagate.
     * No logging: the caller owns the failure, and inside a transaction a swallowed error
     * would let the surrounding change commit with no event to show for it.
     */
    async batchStoreOrThrow(events: IBaseEvent[]): Promise<void> {
        const stopTimer = this.metricTimer('batchStore');
        this.countWrites(events);
        const rows = events.map((event) => this.eventToDbRow(event));
        try {
            for (let i = 0; i < rows.length; i += 1000) {
                await this.db(TABLE).insert(rows.slice(i, i + 1000));
            }
        } finally {
            stopTimer();
        }
    }

    private featureEventAffectsConfiguration = (builder: Knex.QueryBuilder) =>
        builder
            .whereNotNull('feature_name')
            .whereNotIn('type', [
                FEATURE_FAVORITED,
                FEATURE_UNFAVORITED,
                FEATURE_LINK_ADDED,
                FEATURE_LINK_UPDATED,
                FEATURE_LINK_REMOVED,
                FEATURE_PAYLOAD_SCHEMA_UPDATED,
                FEATURE_PAYLOAD_SCHEMA_DELETED,
                FEATURE_POTENTIALLY_STALE_ON,
                FEATURE_COMPLETED,
                FEATURE_UNCOMPLETED,
                FEATURE_STALE_ON,
                FEATURE_STALE_OFF,
                IMPACT_METRIC_CREATED,
                IMPACT_METRIC_UPDATED,
                IMPACT_METRIC_DELETED,
            ])
            .whereNot('type', 'LIKE', 'change-%');

    private eventTypeIsInteresting =
        (opts?: { additionalTypes?: string[]; environment?: string }) =>
        (builder: Knex.QueryBuilder) =>
            builder
                .andWhere((inner) => {
                    this.featureEventAffectsConfiguration(inner);
                    if (opts?.environment && opts.environment !== ALL_ENVS) {
                        inner.andWhere((envInner) => {
                            envInner
                                .where('environment', opts.environment)
                                // Picks up events like archiving, which relate to a feature but have no specific environment set
                                .orWhereNull('environment');
                        });
                    }
                    return inner;
                })
                .orWhereIn('type', [
                    SEGMENT_UPDATED,
                    FEATURE_IMPORT,
                    ...(opts?.additionalTypes ?? []),
                ]);

    /** Configuration revision watermark for polling, delta and cache notifications. */
    async getMaxRevisionId(
        largerThan: number = 0,
        environment?: string,
    ): Promise<number> {
        const stopTimer = this.metricTimer('getMaxRevisionId');
        const row = await this.db(TABLE)
            .max('id')
            .where(
                this.eventTypeIsInteresting({
                    environment,
                    additionalTypes: [FEATURES_IMPORTED],
                }),
            )
            .andWhere('id', '>=', largerThan)
            .first();

        stopTimer();
        return row?.max ?? 0;
    }

    /**
     * Watermark for API-token changes: detects that some token was created,
     * updated or deleted without loading any token data.
     */
    async getMaxTokenRevisionId(largerThan: number = 0): Promise<number> {
        const stopTimer = this.metricTimer('getMaxTokenRevisionId');

        const perType = (type: string) =>
            this.db(TABLE)
                .select('id')
                .where('type', type)
                .andWhere('id', '>=', largerThan);

        // we intentionally picked UNION ALL rather than `type IN (...)`.
        // The IN form lets Postgres rewrite max(id) into a backward scan of events_pkey,
        // which walks every row between max(id) and the newest token event.
        // For an instance whose tokens haven't changed in months that is the whole table.
        // Measured 66x slower.
        // from our numbers: 276 instances (46.5%) are still censored even at 181d
        const row = await this.db
            .from(
                perType(API_TOKEN_CREATED)
                    .unionAll(perType(API_TOKEN_UPDATED))
                    .unionAll(perType(API_TOKEN_DELETED))
                    .as('token_events'),
            )
            .max('id')
            .first();

        stopTimer();

        return row?.max ?? 0;
    }

    async getTokenRevisionRange(start: number, end: number): Promise<IEvent[]> {
        const rows = await this.db
            .select(EVENT_COLUMNS)
            .from(TABLE)
            .where('id', '>', start)
            .andWhere('id', '<=', end)
            .whereIn('type', [
                API_TOKEN_CREATED,
                API_TOKEN_UPDATED,
                API_TOKEN_DELETED,
            ])
            .orderBy('id', 'asc');

        return rows.map(this.rowToEvent);
    }

    /** This method is used for delta/streaming */
    async getRevisionRange(start: number, end: number): Promise<IEvent[]> {
        const stopTimer = this.metricTimer('getRevisionRange');
        const query = this.db
            .select(EVENT_COLUMNS)
            .from(TABLE)
            .where('id', '>', start)
            .andWhere('id', '<=', end)
            .andWhere(
                this.eventTypeIsInteresting({
                    additionalTypes: [SEGMENT_CREATED, SEGMENT_DELETED],
                }),
            )
            .orderBy('id', 'asc');

        const rows = await query;
        stopTimer();
        return rows.map(this.rowToEvent);
    }

    async getDeltaRevisionState(
        environment: string,
        referencedSegmentIds: Set<number> | undefined = undefined,
    ): Promise<EnvironmentVisibleRevisionState> {
        const stopTimer = this.metricTimer('getDeltaRevisionState');
        const shouldFilterEnvironment = environment !== ALL_ENVS;
        const applyEnvironmentFilter = (query: Knex.QueryBuilder) => {
            if (shouldFilterEnvironment) {
                query.andWhere((envInner) => {
                    envInner
                        .where('environment', environment)
                        .orWhereNull('environment');
                });
            }

            return query;
        };

        const projectRows: Array<{
            project?: string;
            revisionId?: number | string;
        }> = await this.db(TABLE)
            .select('project')
            .max({ revisionId: 'id' })
            .where(this.featureEventAffectsConfiguration)
            .modify(applyEnvironmentFilter)
            .whereNotNull('project')
            .groupBy('project');

        const movedRows: Array<{
            project?: string;
            revisionId?: number | string;
        }> = await this.db(TABLE)
            .select(this.db.raw(`data->>'oldProject' as project`))
            .max({ revisionId: 'id' })
            .where({ type: FEATURE_PROJECT_CHANGE })
            .modify(applyEnvironmentFilter)
            .groupByRaw(`data->>'oldProject'`);

        const segmentRows: Array<{
            segmentId?: number | string;
            revisionId?: number | string;
        }> = await this.db(TABLE)
            .select(this.db.raw(`(data->>'id')::int as "segmentId"`))
            .max({ revisionId: 'id' })
            .where({ type: SEGMENT_UPDATED })
            .modify(applyEnvironmentFilter)
            .groupByRaw(`(data->>'id')::int`);

        stopTimer();

        const projectRevisions = new Map<string, number>();
        const segmentRevisions = new Map<number, number>();

        for (const row of [...projectRows, ...movedRows]) {
            if (!row.project) {
                continue;
            }

            const revisionId = Number(row.revisionId ?? 0);
            const currentRevision = projectRevisions.get(row.project) ?? 0;

            if (revisionId > currentRevision) {
                projectRevisions.set(row.project, revisionId);
            }
        }

        for (const row of segmentRows) {
            const segmentId = Number(row.segmentId);
            if (!segmentId) {
                continue;
            }

            segmentRevisions.set(segmentId, Number(row.revisionId ?? 0));
        }

        let maxReferencedSegmentRevision = 0;
        if (referencedSegmentIds === undefined) {
            for (const revisionId of segmentRevisions.values()) {
                maxReferencedSegmentRevision = Math.max(
                    maxReferencedSegmentRevision,
                    revisionId,
                );
            }
        } else {
            for (const segmentId of referencedSegmentIds) {
                maxReferencedSegmentRevision = Math.max(
                    maxReferencedSegmentRevision,
                    segmentRevisions.get(segmentId) ?? 0,
                );
            }
        }

        return {
            projectRevisions,
            maxReferencedSegmentRevision,
            segmentRevisions,
        };
    }

    async delete(key: number): Promise<void> {
        await this.db(TABLE).where({ id: key }).del();
    }

    async deleteAll(): Promise<void> {
        await this.db(TABLE).del();
    }

    destroy(): void {}

    async exists(key: number): Promise<boolean> {
        const result = await this.db.raw(
            `SELECT EXISTS (SELECT 1 FROM ${TABLE} WHERE id = ?) AS present`,
            [key],
        );
        const { present } = result.rows[0];
        return present;
    }

    async query(operations: IQueryOperations[]): Promise<IEvent[]> {
        const stopTimer = this.metricTimer('query');
        try {
            let query: Knex.QueryBuilder = this.select();

            operations.forEach((operation) => {
                if (operation.op === 'where') {
                    query = this.where(query, operation.parameters);
                }

                if (operation.op === 'forFeatures') {
                    query = this.forFeatures(query, operation.parameters);
                }

                if (operation.op === 'beforeDate') {
                    query = this.beforeDate(query, operation.parameters);
                }

                if (operation.op === 'betweenDate') {
                    query = this.betweenDate(query, operation.parameters);
                }
            });

            const rows = await query;
            return rows.map(this.rowToEvent);
        } catch (_e) {
            return [];
        } finally {
            stopTimer();
        }
    }

    async queryCount(operations: IQueryOperations[]): Promise<number> {
        const stopTimer = this.metricTimer('queryCount');
        try {
            let query: Knex.QueryBuilder = this.db.count().from(TABLE);

            operations.forEach((operation) => {
                if (operation.op === 'where') {
                    query = this.where(query, operation.parameters);
                }

                if (operation.op === 'forFeatures') {
                    query = this.forFeatures(query, operation.parameters);
                }

                if (operation.op === 'beforeDate') {
                    query = this.beforeDate(query, operation.parameters);
                }

                if (operation.op === 'betweenDate') {
                    query = this.betweenDate(query, operation.parameters);
                }
            });

            const queryResult = await query.first();
            return Number.parseInt(queryResult.count || 0, 10);
        } catch (_e) {
            return 0;
        } finally {
            stopTimer();
        }
    }

    where(
        query: Knex.QueryBuilder,
        parameters: { [key: string]: string },
    ): Knex.QueryBuilder {
        return query.where(parameters);
    }

    beforeDate(
        query: Knex.QueryBuilder,
        parameters: { dateAccessor: string; date: string },
    ): Knex.QueryBuilder {
        return query.andWhere(parameters.dateAccessor, '>=', parameters.date);
    }

    betweenDate(
        query: Knex.QueryBuilder,
        parameters: { dateAccessor: string; range: string[] },
    ): Knex.QueryBuilder {
        if (parameters.range && parameters.range.length === 2) {
            return query
                .andWhere(parameters.dateAccessor, '>=', parameters.range[0])
                .andWhere(parameters.dateAccessor, '<', parameters.range[1]);
        }

        return query;
    }

    select(): Knex.QueryBuilder {
        return this.db.select(EVENT_COLUMNS).from(TABLE);
    }

    forFeatures(
        query: Knex.QueryBuilder,
        parameters: IForFeaturesParams,
    ): Knex.QueryBuilder {
        return query
            .where({ type: parameters.type, project: parameters.projectId })
            .whereIn('feature_name', parameters.features)
            .whereIn('environment', parameters.environments);
    }

    async get(key: number): Promise<IEvent> {
        const row = await this.db(TABLE).where({ id: key }).first();
        return this.rowToEvent(row);
    }

    async getAll(query?: Object): Promise<IEvent[]> {
        return this.getEvents(query);
    }

    async getEvents(query?: Object): Promise<IEvent[]> {
        const stopTimer = this.metricTimer('getEvents');
        try {
            let qB = this.db
                .select(EVENT_COLUMNS)
                .from(TABLE)
                .limit(100)
                .orderBy([
                    { column: 'created_at', order: 'desc' },
                    { column: 'id', order: 'desc' },
                ]);
            if (query) {
                qB = qB.where(query);
            }
            const rows = await qB;
            return rows.map(this.rowToEvent);
        } catch (_err) {
            return [];
        } finally {
            stopTimer();
        }
    }

    async searchEvents(
        params: IEventSearchParams,
        queryParams: IQueryParam[],
        options?: { withIp?: boolean },
    ): Promise<IEvent[]> {
        const stopTimer = this.metricTimer('searchEvents');
        const query = this.buildSearchQuery(queryParams, params.query)
            .select(options?.withIp ? [...EVENT_COLUMNS, 'ip'] : EVENT_COLUMNS)
            .orderBy([
                { column: 'created_at', order: params.order || 'desc' },
                { column: 'id', order: params.order || 'desc' },
            ])
            .limit(Number(params.limit) ?? 100)
            .offset(Number(params.offset) ?? 0);

        try {
            return (await query).map((row) =>
                options?.withIp
                    ? { ...this.rowToEvent(row), ip: row.ip }
                    : this.rowToEvent(row),
            );
        } catch (_err) {
            return [];
        } finally {
            stopTimer();
        }
    }

    private buildSearchQuery(
        queryParams: IQueryParam[],
        query?: IEventSearchParams['query'],
    ) {
        let searchQuery = this.db.from<IEventTable>(TABLE);

        applyGenericQueryParams(searchQuery, queryParams);

        if (query) {
            searchQuery = searchQuery.where((where) =>
                where
                    .orWhereRaw('data::text ILIKE ?', `%${query}%`)
                    .orWhereRaw('tags::text ILIKE ?', `%${query}%`)
                    .orWhereRaw('pre_data::text ILIKE ?', `%${query}%`),
            );
        }

        return searchQuery;
    }

    async getEventCreators(): Promise<Array<{ id: number; name: string }>> {
        const stopTimer = this.metricTimer('getEventCreators');
        const query = this.db('events')
            .distinctOn('events.created_by_user_id')
            .leftJoin('users', 'users.id', '=', 'events.created_by_user_id')
            .select([
                'events.created_by_user_id as id',
                this.db.raw(`
            CASE
                WHEN events.created_by_user_id = -1337 THEN '${SYSTEM_USER.name}'
                WHEN events.created_by_user_id = -42 THEN '${ADMIN_TOKEN_USER.name}'
                ELSE COALESCE(users.name, events.created_by)
            END as name
        `),
                'users.username',
                'users.email',
            ]);

        const result = await query;
        stopTimer();
        return result
            .filter((row: any) => row.name || row.username || row.email)
            .map((row: any) => ({
                id: Number(row.id),
                name: String(row.name || row.username || row.email),
            }));
    }

    async getProjectRecentEventActivity(
        project: string,
    ): Promise<ProjectActivitySchema> {
        const stopTimer = this.metricTimer('getProjectRecentEventActivity');
        const result = await this.db('events')
            .select(
                this.db.raw("TO_CHAR(created_at::date, 'YYYY-MM-DD') AS date"),
            )
            .count('* AS count')
            .where('project', project)
            .andWhere(
                'created_at',
                '>=',
                this.db.raw("NOW() - INTERVAL '1 year'"),
            )
            .groupBy(this.db.raw("TO_CHAR(created_at::date, 'YYYY-MM-DD')"))
            .orderBy('date', 'asc');

        stopTimer();
        return result.map((row) => ({
            date: row.date,
            count: Number(row.count),
        }));
    }

    rowToEvent(row: IEventTable): IEvent {
        return {
            id: row.id,
            type: row.type as IEventType,
            createdBy: row.created_by,
            createdAt: row.created_at,
            createdByUserId: row.created_by_user_id,
            data: row.data,
            preData: row.pre_data,
            tags: row.tags || [],
            featureName: row.feature_name,
            project: row.project,
            environment: row.environment,
            groupType: row.group_type || undefined,
            groupId: row.group_id || undefined,
            authMethod: row.auth_method || undefined,
        };
    }

    eventToDbRow(e: IBaseEvent): Omit<IEventTable, 'id' | 'created_at'> {
        const transactionContext = this.db.userParams;

        return {
            type: e.type,
            created_by: e.createdBy ?? 'admin',
            created_by_user_id: e.createdByUserId,
            data: Array.isArray(e.data) ? JSON.stringify(e.data) : e.data,
            pre_data: Array.isArray(e.preData)
                ? JSON.stringify(e.preData)
                : e.preData,
            // @ts-expect-error workaround for json-array
            tags: JSON.stringify(e.tags),
            feature_name: e.featureName,
            project: e.project,
            environment: e.environment,
            ip: e.ip,
            user_agent: sanitizeUserAgent(e.userAgent),
            auth_method: e.authMethod ?? null,
            auth_token_id: e.authTokenId ?? null,
            group_type: transactionContext?.type || null,
            group_id: transactionContext?.id || null,
        };
    }

    setMaxListeners(number: number): EventEmitter {
        return this.eventEmitter.setMaxListeners(number);
    }

    on(
        eventName: string | symbol,
        listener: (...args: any[]) => void,
    ): EventEmitter {
        return this.eventEmitter.on(eventName, listener);
    }

    emit(eventName: string | symbol, ...args: any[]): boolean {
        return this.eventEmitter.emit(eventName, ...args);
    }

    off(
        eventName: string | symbol,
        listener: (...args: any[]) => void,
    ): EventEmitter {
        return this.eventEmitter.off(eventName, listener);
    }

    async setUnannouncedToAnnounced(): Promise<IEvent[]> {
        const stopTimer = this.metricTimer('setUnannouncedToAnnounced');
        const rows = await this.db(TABLE)
            .update({ announced: true })
            .where('announced', false)
            .returning(EVENT_COLUMNS);
        stopTimer();
        return rows.map(this.rowToEvent);
    }

    async publishUnannouncedEvents(): Promise<void> {
        const events = await this.setUnannouncedToAnnounced();

        events.forEach((e) => {
            this.eventEmitter.emit(e.type, e);
        });
    }

    async setCreatedByUserId(batchSize: number): Promise<number | undefined> {
        const stopTimer = this.metricTimer('setCreatedByUserId');
        const API_TOKEN_TABLE = 'api_tokens';

        const toUpdate = await this.db(`${TABLE} as e`)
            .joinRaw(
                'LEFT OUTER JOIN users AS u ON e.created_by = u.username OR e.created_by = u.email',
            )
            .joinRaw(
                `LEFT OUTER JOIN ${API_TOKEN_TABLE} AS t on e.created_by = t.username`,
            )
            .whereRaw(
                `e.created_by_user_id IS null AND
                 e.created_by IS NOT null AND
                (u.id IS NOT null OR
                  t.username IS NOT null OR
                  e.created_by in ('unknown', 'migration', 'init-api-tokens')
                )`,
            )
            .orderBy('e.created_at', 'desc')
            .limit(batchSize)
            .select(['e.*', 'u.id AS userid', 't.username']);

        const updatePromises = toUpdate.map(async (row) => {
            if (
                row.created_by === 'unknown' ||
                row.created_by === 'migration' ||
                (row.created_by === 'init-api-tokens' &&
                    row.type === 'api-token-created')
            ) {
                return this.db(TABLE)
                    .update({ created_by_user_id: SYSTEM_USER_ID })
                    .where({ id: row.id });
            }
            if (row.userid) {
                return this.db(TABLE)
                    .update({ created_by_user_id: row.userid })
                    .where({ id: row.id });
            }
            if (row.username) {
                return this.db(TABLE)
                    .update({ created_by_user_id: ADMIN_TOKEN_USER.id })
                    .where({ id: row.id });
            }
            this.logger.warn(`Could not find user for event ${row.id}`);
            return Promise.resolve();
        });

        await Promise.all(updatePromises);
        stopTimer();
        return toUpdate.length;
    }
}

export default EventStore;
