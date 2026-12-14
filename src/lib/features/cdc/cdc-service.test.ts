import { register } from '@prometheus-io/client';
import { EventEmitter } from 'node:events';
import { defaultVariant } from 'unleash-client/lib/variant.js';
import { createTestConfig } from '../../../test/config/test-config.js';
import { UPDATE_REVISION } from '../feature-toggle/configuration-revision-service.js';
import { createFakeCdcService } from './createCdcService.js';
import { peekStepBytes, safetyReadIntervalMs } from './cdc-connector.js';
import { isLsnAfter, type SlotChange } from './cdc-decoder.js';
import { disabledGracePeriodMs } from './cdc-service.js';
import {
    FakeCdcStore,
    fakeEventsTableOid,
    validPublication,
} from './fake-cdc-store.js';

const configWithFlag = (enabled: boolean) =>
    createTestConfig({
        experimental: {
            externalResolver: {
                isEnabled: () => enabled,
                getVariant: () => defaultVariant,
                getStaticContext: () => ({}),
            },
        },
    });

const setUpReadyStore = <T extends FakeCdcStore>(store: T): T => {
    store.slot = { state: 'reserved', position: '0/0' };
    store.publication = validPublication;
    store.checkpoint = { position: '0/0', maxEventId: null };
    return store;
};

const sampleValue = async (
    metric: string,
    { suffix }: { suffix?: string } = {},
) => {
    const sample = suffix ? `${metric}_${suffix}` : metric;
    const values =
        (await register.getSingleMetric(metric)?.get())?.values ?? [];
    const matches = values.find((value) => {
        const name = 'metricName' in value ? value.metricName : metric;
        return name === sample;
    });
    return matches?.value ?? 0;
};

const peeks = (store: FakeCdcStore) =>
    store.calls.filter((call) => call === 'peekChanges').length;

class QueuedPeekStore extends FakeCdcStore {
    batches: SlotChange[][] = [];

    async peekChanges(uptoLsn?: string) {
        await super.peekChanges();
        this.slotActivity = { state: 'inactive', inactiveMs: 0 };
        const commit = this.batches[0]?.at(-1);
        const commitsAtOrPastBound =
            commit && uptoLsn && !isLsnAfter(uptoLsn, commit.position);
        if (commitsAtOrPastBound) {
            return [];
        }
        if (commit && isLsnAfter(commit.position, this.walInsertLsn)) {
            this.walInsertLsn = commit.position;
        }
        return this.batches.shift() ?? [];
    }
}

const committedEvent = (id: number): SlotChange[] => {
    const position = (offset: number) =>
        `0/${(id * 0x30 + offset).toString(16).toUpperCase()}`;
    return [
        {
            position: position(0x10),
            tag: 'B',
            relation: null,
            id: null,
            secondsSinceCommit: null,
        },
        {
            position: position(0x20),
            tag: 'I',
            relation: fakeEventsTableOid,
            id: String(id),
            secondsSinceCommit: null,
        },
        {
            position: position(0x30),
            tag: 'C',
            relation: null,
            id: null,
            secondsSinceCommit: 0.2,
        },
    ];
};

test('when the flag was never enabled, checks once and drops nothing', async () => {
    let time = 0;
    const store = new FakeCdcStore();
    const service = createFakeCdcService(
        configWithFlag(false),
        new EventEmitter(),
        () => time,
        store,
    );
    await service.tick();
    const callsAfterFirstTick = [...store.calls];

    time += disabledGracePeriodMs;
    await service.tick();

    expect(store.calls).toEqual(callsAfterFirstTick);
    expect(callsAfterFirstTick).not.toContain('dropSlot');
});

test('reads only when the revision moves or the safety interval passes', async () => {
    let time = 0;
    const store = setUpReadyStore(new FakeCdcStore());
    const revisions = new EventEmitter();
    const service = createFakeCdcService(
        configWithFlag(true),
        revisions,
        () => time,
        store,
    );
    await service.tick();
    const callsAfterFirstRead = [...store.calls];

    time += 1000;
    await service.tick();

    expect(store.calls).toEqual(callsAfterFirstRead);

    revisions.emit(UPDATE_REVISION, 1);
    time += 1000;
    await service.tick();

    expect(peeks(store)).toBe(2);

    time += safetyReadIntervalMs;
    await service.tick();

    expect(peeks(store)).toBe(3);
});

test('reads a new revision from one instance only', async () => {
    let time = 0;
    const store = setUpReadyStore(new QueuedPeekStore());
    const revisions = new EventEmitter();
    const newService = () =>
        createFakeCdcService(
            configWithFlag(true),
            revisions,
            () => time,
            store,
        );
    const instances = [newService(), newService()];
    for (const instance of instances) {
        await instance.tick();
    }
    store.batches = [committedEvent(1)];
    const peeksBefore = peeks(store);

    revisions.emit(UPDATE_REVISION, 1);
    time += 1000;
    for (const instance of instances) {
        await instance.tick();
    }

    expect(peeks(store) - peeksBefore).toBe(1);
});

test('keeps reading until a read finds nothing new', async () => {
    let time = 0;
    const store = setUpReadyStore(new QueuedPeekStore());
    const revisions = new EventEmitter();
    const service = createFakeCdcService(
        configWithFlag(true),
        revisions,
        () => time,
        store,
    );
    await service.tick();
    store.batches = [committedEvent(1), committedEvent(2)];
    store.slotActivity = {
        state: 'inactive',
        inactiveMs: safetyReadIntervalMs,
    };
    time += safetyReadIntervalMs;
    revisions.emit(UPDATE_REVISION, 1);
    const peeksBefore = peeks(store);

    for (let tick = 0; tick < 5; tick++) {
        time += 1000;
        await service.tick();
    }

    expect(peeks(store) - peeksBefore).toBe(3);
});

test('reads a slot far behind in steps until it catches up', async () => {
    let time = 0;
    const store = setUpReadyStore(new QueuedPeekStore());
    const service = createFakeCdcService(
        configWithFlag(true),
        new EventEmitter(),
        () => time,
        store,
    );
    await service.tick();
    const lastEventId = Number((3n * peekStepBytes) / 0x30n);
    const lastBatch = committedEvent(lastEventId);
    const lastCommitLsn = lastBatch[2].position;
    store.batches = [committedEvent(1), lastBatch];
    store.walFlushLsn = lastCommitLsn;
    store.walInsertLsn = lastCommitLsn;
    store.slotActivity = {
        state: 'inactive',
        inactiveMs: safetyReadIntervalMs,
    };
    time += safetyReadIntervalMs;
    const peeksBefore = peeks(store);

    for (let tick = 0; tick < 6; tick++) {
        time += 1000;
        await service.tick();
    }

    expect(store.checkpoint).toEqual(
        expect.objectContaining({
            position: lastCommitLsn,
            maxEventId: lastEventId,
        }),
    );
    expect(peeks(store) - peeksBefore).toBe(5);
});

test('only one instance repairs a lost position', async () => {
    const time = 0;
    const store = new FakeCdcStore();
    store.publication = validPublication;
    store.checkpoint = {
        position: '0/0',
        maxEventId: null,
        epoch: 1,
        repairAfterLsn: '0/0',
        claimedAt: time,
    };
    const revisions = new EventEmitter();
    const newService = () =>
        createFakeCdcService(
            configWithFlag(true),
            revisions,
            () => time,
            store,
        );
    const instances = [newService(), newService()];

    for (const instance of instances) {
        await instance.tick();
    }
    await new Promise((resolve) => setImmediate(resolve));

    expect(store.calls.filter((call) => call === 'createSlot')).toHaveLength(1);
});

test('publishes a repaired position as the new stream start only once older transactions have ended', async () => {
    let time = 0;
    const newSlotPosition = '0/100';
    const store = new QueuedPeekStore();
    store.publication = validPublication;
    store.walInsertLsn = newSlotPosition;
    store.checkpoint = {
        position: '0/0',
        maxEventId: null,
        streamStart: '0/0',
        epoch: 1,
        repairAfterLsn: '0/0',
        claimedAt: time,
    };
    store.hasOlderTransactions = true;
    const revisions = new EventEmitter();
    const service = createFakeCdcService(
        configWithFlag(true),
        revisions,
        () => time,
        store,
    );
    const tickOnWake = async () => {
        time += 1000;
        revisions.emit(UPDATE_REVISION, time);
        await service.tick();
        await new Promise((resolve) => setImmediate(resolve));
    };

    for (let tick = 0; tick < 4; tick++) {
        await tickOnWake();
    }

    expect(store.checkpoint).toEqual(
        expect.objectContaining({
            position: newSlotPosition,
            streamStart: '0/0',
        }),
    );
    expect(await sampleValue('cdc_stream_start_pending')).toBe(1);
    const waitsBefore = await sampleValue('cdc_stream_start_wait_seconds', {
        suffix: 'count',
    });

    store.hasOlderTransactions = false;
    store.batches = [committedEvent(10)];
    await tickOnWake();

    expect(await sampleValue('cdc_stream_start_pending')).toBe(0);
    expect(
        await sampleValue('cdc_stream_start_wait_seconds', {
            suffix: 'count',
        }),
    ).toBe(waitsBefore + 1);

    expect(store.checkpoint).toEqual(
        expect.objectContaining({
            streamStart: newSlotPosition,
            maxEventId: 10,
        }),
    );
    expect(store.checkpoint).not.toHaveProperty('pendingStreamStart');
});

test('reads a new event without a repair after another instance replaced the events table', async () => {
    let time = 0;
    const store = setUpReadyStore(new QueuedPeekStore());
    store.publication = { state: 'valid', eventsTableOid: '99' };
    const revisions = new EventEmitter();
    const service = createFakeCdcService(
        configWithFlag(true),
        revisions,
        () => time,
        store,
    );
    await service.tick();
    store.publication = validPublication;
    store.batches = [committedEvent(1), committedEvent(1)];

    revisions.emit(UPDATE_REVISION, 1);
    time += 1000;
    await service.tick();

    expect(store.checkpoint).toEqual(
        expect.objectContaining({ maxEventId: 1 }),
    );
});
