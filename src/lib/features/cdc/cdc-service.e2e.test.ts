import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { register } from '@prometheus-io/client';
import { defaultVariant } from 'unleash-client/lib/variant.js';
import type { Db } from '../../db/db.js';
import { FEATURE_CREATED } from '../../events/index.js';
import dbInit, {
    type ITestDb,
} from '../../../test/e2e/helpers/database-init.js';
import { UPDATE_REVISION } from '../feature-toggle/configuration-revision-service.js';
import { createCdcService } from './createCdcService.js';
import {
    disabledGracePeriodMs,
    type CdcService,
    minAutoLogicalDecodingVersionNum,
    minServerVersionNum,
} from './cdc-service.js';
import { CdcStore, cdcSettingsKey } from './cdc-store.js';
import type { Checkpoint } from './cdc-store-type.js';

let db: ITestDb;
let store: CdcStore;
let isFlagEnabled = false;
let time = 0;
const revisions = new EventEmitter();
let hasLogicalDecoding = false;
let isSupportedVersion = false;
beforeAll(async () => {
    db = await dbInit('cdc', undefined, {
        experimental: {
            externalResolver: {
                isEnabled: () => isFlagEnabled,
                getVariant: () => defaultVariant,
                getStaticContext: () => ({}),
            },
        },
    });
    store = new CdcStore(db.rawDatabase, db.config.db.schema);
    const { walLevel, serverVersionNum } = await store.getServerSettings();
    hasLogicalDecoding =
        walLevel === 'logical' ||
        (walLevel === 'replica' &&
            serverVersionNum >= minAutoLogicalDecodingVersionNum);
    isSupportedVersion = serverVersionNum >= minServerVersionNum;
});

afterEach(async () => {
    isFlagEnabled = false;
    time = 0;
    await db.rawDatabase.raw(
        'SELECT pg_drop_replication_slot(slot_name) FROM pg_replication_slots WHERE database = current_database()',
    );
    const { rows } = await db.rawDatabase.raw(
        "SELECT pubname FROM pg_publication WHERE pubname LIKE 'unleash_cdc_%'",
    );
    for (const { pubname } of rows) {
        await db.rawDatabase.raw('DROP PUBLICATION ??', [pubname]);
    }
    await db.stores.settingStore.delete(cdcSettingsKey);
});

afterAll(async () => {
    await db.destroy();
});

const newService = () =>
    createCdcService(db.rawDatabase, db.config, revisions, () => time);

const storeEvent = async (writer: Db = db.rawDatabase): Promise<number> => {
    const [row] = await writer('events')
        .insert({ type: FEATURE_CREATED, created_by: 'test' })
        .returning('id');
    return row.id;
};

const commitLate = async (): Promise<number> => {
    const late = await db.rawDatabase.transaction();
    await storeEvent(late);
    await storeEvent(late);
    const committedFirst = await storeEvent();
    await late.commit();
    return committedFirst;
};

const getCheckpoint = () =>
    db.stores.settingStore.get<Checkpoint>(cdcSettingsKey);

const counterValue = async (name: string) =>
    (await register.getSingleMetric(name)?.get())?.values[0]?.value ?? 0;

const lateCommits = () => counterValue('cdc_late_commits_total');

const eventsRead = () => counterValue('cdc_changes_read_total');

const wakeReadDelays = async () => {
    const name = 'cdc_read_delay_seconds';
    const values = (await register.getSingleMetric(name)?.get())?.values ?? [];
    const total = (suffix: string) =>
        values.find(
            (value) =>
                'metricName' in value &&
                value.metricName === `${name}_${suffix}` &&
                value.labels.trigger === 'wake',
        )?.value ?? 0;
    return { count: total('count'), sum: total('sum') };
};

const publicationExists = async () =>
    (await store.getPublication()).state !== 'missing';

describe('local only: with logical decoding', () => {
    beforeEach((context) => {
        if (!isSupportedVersion) {
            context.skip('needs PostgreSQL 18 or newer');
        }
        if (!hasLogicalDecoding) {
            context.skip(
                'needs wal_level=logical, or replica on PostgreSQL 19 or newer',
            );
        }
    });

    test('publishes a new stream start only once older transactions have ended', async () => {
        isFlagEnabled = true;
        const tickUntil = async (
            service: CdcService,
            isDone: (checkpoint?: Checkpoint) => boolean,
        ) => {
            for (let tick = 0; tick < 50; tick++) {
                if (isDone(await getCheckpoint())) {
                    return;
                }
                time += 1000;
                revisions.emit(UPDATE_REVISION, time);
                await service.tick();
                await new Promise((resolve) => setTimeout(resolve, 20));
            }
            throw new Error('the checkpoint never reached the expected state');
        };
        await tickUntil(newService(), (checkpoint) =>
            Boolean(checkpoint?.streamStart),
        );
        const older = await db.rawDatabase.transaction();
        try {
            await older.raw('SELECT pg_current_xact_id()');
            await db.stores.settingStore.delete(cdcSettingsKey);
            const service = newService();

            await tickUntil(service, (checkpoint) =>
                Boolean(checkpoint?.pendingStreamStart),
            );
            for (let tick = 0; tick < 3; tick++) {
                time += 1000;
                revisions.emit(UPDATE_REVISION, time);
                await service.tick();
            }
            const reseeded = await getCheckpoint();

            expect(reseeded?.streamStart).toBeUndefined();

            await older.commit();
            await tickUntil(service, (checkpoint) =>
                Boolean(checkpoint?.streamStart),
            );

            expect((await getCheckpoint())?.streamStart).toBe(
                reseeded?.pendingStreamStart?.position,
            );
        } finally {
            if (!older.isCompleted()) {
                await older.rollback();
            }
        }
    });

    test('reads a late commit and counts it as late', async () => {
        isFlagEnabled = true;
        const service = newService();
        await service.tick();
        const lateBefore = await lateCommits();
        const readBefore = await eventsRead();
        const delaysBefore = await wakeReadDelays();

        const committedFirst = await commitLate();
        revisions.emit(UPDATE_REVISION, committedFirst);
        await service.tick();

        expect(await lateCommits()).toBe(lateBefore + 1);
        expect(await eventsRead()).toBe(readBefore + 3);
        const delays = await wakeReadDelays();
        expect(delays.count).toBe(delaysBefore.count + 2);
        expect(delays.sum - delaysBefore.sum).toBeGreaterThan(0);
        expect(delays.sum - delaysBefore.sum).toBeLessThan(60);
        expect((await getCheckpoint())?.maxEventId).toBe(committedFirst);
    });

    test('turning the flag off drops our checkpoint, slot, and publication without touching other slots', async () => {
        isFlagEnabled = true;
        await newService().tick();
        const otherSlot = `not_ours_${randomUUID().replace(/-/g, '')}`;
        await db.rawDatabase.raw(
            "SELECT pg_create_logical_replication_slot(?, 'pgoutput')",
            [otherSlot],
        );

        isFlagEnabled = false;
        const service = newService();
        await service.tick();
        time += disabledGracePeriodMs;
        await service.tick();

        expect(await getCheckpoint()).toBeUndefined();
        expect((await store.getSlot()).state).toBe('missing');
        expect(await publicationExists()).toBe(false);
        const { rows } = await db.rawDatabase.raw(
            'SELECT 1 FROM pg_replication_slots WHERE slot_name = ?',
            [otherSlot],
        );
        expect(rows).toHaveLength(1);
    });
});
