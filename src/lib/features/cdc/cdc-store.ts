import type { Knex } from 'knex';
import type { Db } from '../../db/db.js';
import {
    OBJECT_IN_USE,
    QUERY_CANCELED,
    UNDEFINED_OBJECT,
} from '../../error/db-error.js';
import { createCounter, createHistogram } from '../../util/metrics/index.js';
import timer from '../../util/timer.js';
import type { SlotChange } from './cdc-decoder.js';
import type {
    ICdcStore,
    PublicationStatus,
    ServerSettings,
    SlotStatus,
    Checkpoint,
} from './cdc-store-type.js';

export const cdcSettingsKey = 'cdc.checkpoint';

const peekBatchSize = 1000;

// Well under the 30 seconds a request waits for a pool connection, so a slow
// peek can't starve requests for that long.
const peekStatementTimeout = '10s';

const setUpTimeout = '5s';

const minInactiveSinceVersionNum = 170000;

const commitLocally = <T>(
    db: Db,
    write: (trx: Knex.Transaction) => Promise<T>,
): Promise<T> =>
    db.transaction(async (trx) => {
        // Don't let an unavailable synchronous standby block the connector or
        // shutdown on these commits.
        await trx.raw('SET LOCAL synchronous_commit = local');
        return write(trx);
    });

const peekTimeoutsCounter = createCounter({
    name: 'cdc_peek_timeouts_total',
    help: 'CDC peeks that hit the statement timeout',
});

type TimedStep = 'peek' | 'checkpoint-write' | 'slot-advance' | 'slot-create';

const stepBuckets = [
    0.001, 0.0025, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 15,
];

// Remove after the experiment:
// - Connection wait and hold times: pool cost, for tuning peek and set-up
//   timeouts.
// - Refused peeks and checkpoint write conflicts: instance contention, for
//   tuning the recent-read window and failure backoff.
const connectionWaitHistogram = createHistogram({
    name: 'cdc_connection_wait_seconds',
    help: 'Seconds a CDC step waits for a DB pool connection, by step (for a step in a transaction, includes the statements that open it)',
    labelNames: ['step'],
    buckets: stepBuckets,
});

const connectionHeldHistogram = createHistogram({
    name: 'cdc_connection_held_seconds',
    help: 'Seconds a CDC step holds its DB connection, by step',
    labelNames: ['step'],
    buckets: stepBuckets,
});

const peeksRefusedCounter = createCounter({
    name: 'cdc_peeks_refused_total',
    help: 'CDC peeks refused because another session holds the slot',
});

const checkpointWriteConflictsCounter = createCounter({
    name: 'cdc_checkpoint_write_conflicts_total',
    help: 'CDC checkpoint writes that lost a compare-and-set to another instance',
});

const timeStep = async <T>(
    step: TimedStep,
    run: (markAcquired: () => void) => PromiseLike<T>,
): Promise<T> => {
    const elapsed = timer.new();
    let connectionWaitSeconds: number | undefined;
    try {
        return await run(() => {
            connectionWaitSeconds = elapsed();
        });
    } finally {
        const total = elapsed();
        connectionWaitHistogram
            .labels({ step })
            .observe(connectionWaitSeconds ?? total);
        if (connectionWaitSeconds !== undefined) {
            connectionHeldHistogram
                .labels({ step })
                .observe(total - connectionWaitSeconds);
        }
    }
};

export class CdcStore implements ICdcStore {
    private replicationNames?: { slot: string; publication: string };

    private serverVersionNum?: number;

    constructor(
        private readonly db: Db,
        private readonly schema: string,
    ) {}

    async getSlotName(): Promise<string> {
        return (await this.resolveReplicationNames()).slot;
    }

    async getPublicationName(): Promise<string> {
        return (await this.resolveReplicationNames()).publication;
    }

    async getServerSettings(): Promise<ServerSettings> {
        const { rows } = await this.db.raw(
            `SELECT current_setting('wal_level') AS wal_level,
                current_setting('server_version_num')::int AS version,
                current_setting('max_slot_wal_keep_size', true) AS slot_keep_size`,
        );
        return {
            walLevel: rows[0].wal_level,
            serverVersionNum: rows[0].version,
            maxSlotWalKeepSize: rows[0].slot_keep_size,
        };
    }

    async checkReplicationPrivilege(): Promise<void> {
        try {
            // Peeking a nonexistent slot throws 42501
            // without the REPLICATION privilege and 42704 with it.
            await this.db.raw(
                "SELECT 1 FROM pg_logical_slot_peek_binary_changes('unleash_cdc_probe_nonexistent', NULL, 1, 'proto_version', '1', 'publication_names', ?)",
                [await this.getPublicationName()],
            );
        } catch (error) {
            if (error.code !== UNDEFINED_OBJECT) {
                throw error;
            }
        }
    }

    async getPublication(table = 'events'): Promise<PublicationStatus> {
        // Query the catalog directly since pg_publication_tables blocks behind
        // migration locks on events. Also check that id is the first live
        // column of events because peek reads it from there.
        const { rows } = await this.db.raw(
            `WITH events AS (SELECT to_regclass(format('%I.%I', ?::text, ?::text)) AS relid)
            SELECT p.pubinsert
                AND NOT (p.pubupdate OR p.pubdelete OR p.pubtruncate OR p.puballtables)
                AND p.pubviaroot
                AND NOT EXISTS (SELECT 1 FROM pg_publication_namespace n WHERE n.pnpubid = p.oid)
                AND (SELECT count(*) FROM pg_publication_rel r WHERE r.prpubid = p.oid) = 1
                AND EXISTS (SELECT 1 FROM pg_publication_rel r WHERE r.prpubid = p.oid
                    AND r.prrelid = e.relid AND r.prattrs IS NULL AND r.prqual IS NULL)
                AND (SELECT a.attname FROM pg_attribute a WHERE a.attrelid = e.relid
                    AND a.attnum > 0 AND NOT a.attisdropped ORDER BY a.attnum LIMIT 1) = 'id'
                AS ours,
                e.relid::oid::text AS events_table
            FROM pg_publication p, events e
            WHERE p.pubname = ?`,
            [this.schema, table, await this.getPublicationName()],
        );
        if (rows.length === 0) {
            return { state: 'missing' };
        }
        return rows[0].ours === true
            ? { state: 'valid', eventsTableOid: rows[0].events_table }
            : { state: 'invalid' };
    }

    async createPublication(): Promise<void> {
        const publication = await this.getPublicationName();
        await commitLocally(this.db, async (trx) => {
            await trx.raw(`SET LOCAL lock_timeout = '${setUpTimeout}'`);
            await trx.raw(`SET LOCAL statement_timeout = '${setUpTimeout}'`);
            await trx.raw('DROP PUBLICATION IF EXISTS ??', [publication]);
            // Publishing via the partition root means inserts still name events
            // as their table even if it becomes partitioned.
            await trx.raw(
                `CREATE PUBLICATION ?? FOR TABLE ??.events
                    WITH (publish = 'insert', publish_via_partition_root = true)`,
                [publication, this.schema],
            );
        });
    }

    async dropPublication(): Promise<void> {
        const publication = await this.getPublicationName();
        await commitLocally(this.db, (trx) =>
            trx.raw('DROP PUBLICATION IF EXISTS ??', [publication]),
        );
    }

    async createSlot(): Promise<void> {
        const slot = await this.getSlotName();
        await timeStep('slot-create', (markAcquired) =>
            commitLocally(this.db, async (trx) => {
                markAcquired();
                // Slot creation waits for every open transaction on the server.
                // If it hits the timeout, it gives up and we retry later.
                await trx.raw(
                    `SET LOCAL statement_timeout = '${setUpTimeout}'`,
                );
                await trx.raw(
                    "SELECT pg_create_logical_replication_slot(?, 'pgoutput')",
                    [slot],
                );
            }),
        );
    }

    async dropSlot(): Promise<void> {
        await this.db.raw(
            `SELECT pg_drop_replication_slot(slot_name) FROM pg_replication_slots
                WHERE slot_name = ? AND database = current_database()`,
            [await this.getSlotName()],
        );
    }

    async dropStaleSlot(repairAfterLsn: string): Promise<void> {
        // Skips healthy slots that started above repairAfterLsn, or are still
        // being created (no confirmed_flush_lsn yet) so a stale repair never
        // drops another instance's new slot.
        await this.db.raw(
            `SELECT pg_drop_replication_slot(slot_name) FROM pg_replication_slots
                WHERE slot_name = ? AND database = current_database()
                    AND (wal_status = 'lost' OR confirmed_flush_lsn <= ?::pg_lsn)`,
            [await this.getSlotName(), repairAfterLsn],
        );
    }

    async getSlot(): Promise<SlotStatus> {
        this.serverVersionNum ??= (
            await this.getServerSettings()
        ).serverVersionNum;
        const inactiveMsSql =
            this.serverVersionNum >= minInactiveSinceVersionNum
                ? 'extract(epoch FROM now() - s.inactive_since) * 1000'
                : 'NULL';
        const { rows } = await this.db.raw(
            `SELECT s.wal_status, s.confirmed_flush_lsn::text AS position,
                pg_wal_lsn_diff(pg_current_wal_lsn(), s.restart_lsn)::float8 AS retained,
                pg_wal_lsn_diff(pg_current_wal_flush_lsn(), s.confirmed_flush_lsn)::float8 AS lag,
                s.active, (${inactiveMsSql})::float8 AS inactive_ms
            FROM pg_replication_slots s
            WHERE s.slot_name = ? AND s.database = current_database()`,
            [await this.getSlotName()],
        );
        if (rows.length === 0) {
            return {
                state: 'missing',
                position: null,
                retainedBytes: null,
                lagBytes: null,
                activity: { state: 'inactive', inactiveMs: null },
            };
        }
        return {
            state: rows[0].wal_status ?? 'unknown',
            position: rows[0].position,
            retainedBytes: rows[0].retained,
            lagBytes: rows[0].lag,
            activity: rows[0].active
                ? { state: 'active' }
                : { state: 'inactive', inactiveMs: rows[0].inactive_ms },
        };
    }

    async peekChanges(uptoLsn?: string): Promise<SlotChange[]> {
        const slot = await this.getSlotName();
        const publication = await this.getPublicationName();
        try {
            const { rows } = await timeStep('peek', (markAcquired) =>
                this.db.transaction(async (trx) => {
                    markAcquired();
                    await trx.raw(
                        `SET LOCAL statement_timeout = '${peekStatementTimeout}'`,
                    );
                    // Offsets follow pgoutput's Insert (table oid 1-4, first
                    // column length 9-12, value from 13) and Commit (timestamp
                    // 18-25) layouts (`substring` counts from 1).
                    // https://www.postgresql.org/docs/current/protocol-logicalrep-message-formats.html
                    return trx.raw<{ rows: SlotChange[] }>(
                        `SELECT lsn::text AS position,
                            chr(get_byte(data, 0)) AS tag,
                            CASE WHEN get_byte(data, 0) = ascii('I') THEN
                                ((get_byte(data, 1)::bigint << 24) | (get_byte(data, 2) << 16)
                                    | (get_byte(data, 3) << 8) | get_byte(data, 4))::text
                            END AS relation,
                            CASE WHEN get_byte(data, 0) = ascii('I') THEN
                                CASE WHEN get_byte(data, 5) = ascii('N') THEN
                                    CASE WHEN get_byte(data, 8) = ascii('t') THEN
                                        convert_from(substring(data FROM 14 FOR
                                            (get_byte(data, 9) << 24) | (get_byte(data, 10) << 16)
                                                | (get_byte(data, 11) << 8) | get_byte(data, 12)), 'UTF8')
                                    END
                                END
                            END AS id,
                            CASE WHEN get_byte(data, 0) = ascii('C') THEN
                                extract(epoch FROM statement_timestamp() - (timestamptz '2000-01-01 00:00:00+00'
                                    + ('x' || encode(substring(data FROM 19 FOR 8), 'hex'))::bit(64)::bigint
                                        * interval '1 microsecond'))::float8
                            END AS "secondsSinceCommit"
                        FROM pg_logical_slot_peek_binary_changes(
                            ?, ?::pg_lsn, ?, 'proto_version', '1', 'publication_names', ?)`,
                        [slot, uptoLsn ?? null, peekBatchSize, publication],
                    );
                }),
            );
            return rows;
        } catch (error) {
            if (error.code === QUERY_CANCELED) {
                peekTimeoutsCounter.inc();
            }
            if (error.code === OBJECT_IN_USE) {
                peeksRefusedCounter.inc();
            }
            throw error;
        }
    }

    async advanceSlot(position: string): Promise<void> {
        const slot = await this.getSlotName();
        await timeStep('slot-advance', (markAcquired) =>
            this.db
                .raw(
                    'SELECT 1 FROM pg_replication_slot_advance(?, ?::pg_lsn)',
                    [slot, position],
                )
                .on('query', markAcquired),
        );
    }

    async getWalFlushLsn(): Promise<string> {
        const { rows } = await this.db.raw(
            'SELECT pg_current_wal_flush_lsn()::text AS position',
        );
        return rows[0].position;
    }

    async getWalInsertLsn(): Promise<string> {
        const { rows } = await this.db.raw(
            'SELECT pg_current_wal_insert_lsn()::text AS position',
        );
        return rows[0].position;
    }

    async assignTransactionId(): Promise<string> {
        const { rows } = await commitLocally(this.db, (trx) =>
            trx.raw('SELECT pg_current_xact_id()::text AS xid'),
        );
        return rows[0].xid;
    }

    async haveTransactionsBeforeEnded(xid: string): Promise<boolean> {
        const { rows } = await this.db.raw(
            'SELECT pg_snapshot_xmin(pg_current_snapshot()) > ?::xid8 AS ended',
            [xid],
        );
        return rows[0].ended;
    }

    async getCheckpoint(): Promise<Checkpoint | undefined> {
        const row = await this.db('settings')
            .select('content')
            .where('name', cdcSettingsKey)
            .first();
        return row?.content;
    }

    async initializeCheckpoint(storedAt: number): Promise<string | undefined> {
        const slot = await this.getSlotName();
        const { rows } = await commitLocally(this.db, (trx) =>
            trx.raw(
                `INSERT INTO settings (name, content)
                SELECT ?, json_build_object(
                    'position', confirmed_flush_lsn::text,
                    'maxEventId', null,
                    'pendingStreamStart', json_build_object(
                        'position', confirmed_flush_lsn::text,
                        'afterXid', pg_current_xact_id()::text,
                        'storedAt', ?::bigint))
                FROM pg_replication_slots
                WHERE slot_name = ? AND database = current_database()
                    AND confirmed_flush_lsn IS NOT NULL
                ON CONFLICT (name) DO NOTHING
                RETURNING content->>'position' AS position`,
                [cdcSettingsKey, storedAt, slot],
            ),
        );
        return rows[0]?.position;
    }

    async compareAndSetCheckpoint(
        expected: Checkpoint,
        next: Checkpoint,
    ): Promise<boolean> {
        const updated = await timeStep('checkpoint-write', (markAcquired) =>
            commitLocally(this.db, (trx) => {
                markAcquired();
                return trx('settings')
                    .where('name', cdcSettingsKey)
                    .whereRaw('content::jsonb = ?::jsonb', [
                        JSON.stringify(expected),
                    ])
                    .update({ content: JSON.stringify(next) });
            }),
        );
        const written = updated === 1;
        if (!written) {
            checkpointWriteConflictsCounter.inc();
        }
        return written;
    }

    async deleteCheckpoint(): Promise<void> {
        await commitLocally(this.db, (trx) =>
            trx('settings').where('name', cdcSettingsKey).del(),
        );
    }

    private async resolveReplicationNames(): Promise<{
        slot: string;
        publication: string;
    }> {
        if (!this.replicationNames) {
            const { rows } = await this.db.raw(
                `SELECT d.oid AS database, n.oid AS schema
                FROM pg_database d, pg_namespace n
                WHERE d.datname = current_database() AND n.nspname = ?`,
                [this.schema],
            );
            // Slot names are unique per server and publication names are unique
            // per database. Include the oids to avoid collisions across
            // databases and schemas.
            this.replicationNames = {
                slot: `unleash_cdc_${rows[0].database}_${rows[0].schema}`,
                publication: `unleash_cdc_${rows[0].schema}`,
            };
        }
        return this.replicationNames;
    }
}
