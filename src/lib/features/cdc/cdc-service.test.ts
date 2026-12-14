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
