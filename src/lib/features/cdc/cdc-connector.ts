import type { Logger } from '../../logger.js';
import { OBJECT_IN_USE } from '../../error/db-error.js';
import { createCounter, createHistogram } from '../../util/metrics/index.js';
import {
    type CommittedTransaction,
    type CdcDecoder,
    formatLsn,
    isLsnAfter,
    parseLsn,
    UndecodableRecordError,
} from './cdc-decoder.js';
import type {
    Checkpoint,
    ICdcStore,
    SlotStatus,
    SlotState,
} from './cdc-store-type.js';
import { omitKeys } from '../../util/omit-keys.js';

const positionLossReasons = [
    'slot-missing',
    'slot-invalidated',
    'slot-ahead',
    'publication-missing',
    'checkpoint-missing',
    'undecodable-record',
] as const;

type PositionLossReason = (typeof positionLossReasons)[number];

export type ReadRequest = { checkReplication: boolean } & (
    | { kind: 'safety'; continuing: boolean }
    | { kind: 'wake'; revision: number }
);

export type CycleResult =
    | { kind: 'committed' }
    | { kind: 'nothing-new' }
    | { kind: 'skipped' }
    | { kind: 'another-instance' }
    | { kind: 'no-checkpoint' }
    | { kind: 'stopped'; reason: PositionLossReason };

const walSegmentSize = 16n * 1024n * 1024n;

// If a slot is further behind than this, read in steps of this size. That way
// no single peek has to decode the whole backlog within its statement timeout.
export const peekStepBytes = 1024n * 1024n * 1024n;

export const safetyReadIntervalMs = 30_000;

const lossReasonBySlotState: Partial<Record<SlotState, PositionLossReason>> = {
    missing: 'slot-missing',
    lost: 'slot-invalidated',
};

const changesReadCounter = createCounter({
    name: 'cdc_changes_read_total',
    help: 'Changes read, counted when the checkpoint commits',
});

const streamStartWaitHistogram = createHistogram({
    name: 'cdc_stream_start_wait_seconds',
    help: 'Seconds from storing a new CDC stream start to publishing it',
    buckets: [0.1, 1, 5, 15, 30, 60, 120, 300, 600, 1800, 3600],
});

const positionsLostCounter = createCounter({
    name: 'cdc_positions_lost_total',
    help: 'Number of times CDC lost its position, by reason',
    labelNames: ['reason'],
});

// Labelled series only export once counted, so a fresh pod's rate would miss
// the first loss.
for (const reason of positionLossReasons) {
    positionsLostCounter.labels({ reason }).inc(0);
}

const checkpointsCreatedCounter = createCounter({
    name: 'cdc_checkpoints_created_total',
    help: 'Number of times CDC stored a new starting position because none was stored',
});

// After the experiment, remove cdc_late_commits_total and the trigger label
// from cdc_read_delay_seconds (the metric stays).
const lateCommitsCounter = createCounter({
    name: 'cdc_late_commits_total',
    help: 'Committed transactions with a row id lower than the highest id already read',
});

const readDelayHistogram = createHistogram({
    name: 'cdc_read_delay_seconds',
    help: "Seconds from a transaction's commit to its read, on the database's clock, by what triggered the read",
    labelNames: ['trigger'],
    buckets: [0.1, 0.25, 0.5, 1, 2.5, 5, 10, 20, 30, 45, 60, 120, 300],
});

type ReadResult =
    | { kind: 'nothing-new' }
    | { kind: 'advance-slot-only' }
    | {
          kind: 'advance';
          checkpoint: Checkpoint;
          lateCommits: number;
          transactions: CommittedTransaction[];
          // The read may have stopped at the batch limit or step bound, so
          // read again without waiting for a new trigger.
          readAgain: boolean;
      };

type ReadableTarget = { kind: 'readable'; eventsTableOid: string };

const hasReadPast = ({ maxEventId }: Checkpoint, revision: number): boolean =>
    maxEventId !== null && maxEventId >= revision;

const recentReadWindowMs = safetyReadIntervalMs / 2;

const isReadByAnotherInstance = (
    { activity }: SlotStatus,
    read: ReadRequest,
): boolean => {
    if (activity.state === 'active') {
        return true;
    }
    const isFreshSafetyRead = read.kind === 'safety' && !read.continuing;
    const wasReadRecently =
        activity.inactiveMs !== null &&
        activity.inactiveMs < recentReadWindowMs;
    return isFreshSafetyRead && wasReadRecently;
};

export class CdcConnector {
    private hasSeenCheckpoint = false;

    private eventsTableOid?: string;

    constructor(
        private readonly store: ICdcStore,
        private readonly decoder: CdcDecoder,
        private readonly logger: Logger,
        private readonly now: () => number,
    ) {}

    forgetSeenCheckpoint(): void {
        this.hasSeenCheckpoint = false;
    }

    async runCycle(read: ReadRequest): Promise<CycleResult> {
        // Read the slot before the checkpoint, or another instance advancing
        // both in between looks like the slot ran ahead.
        const slot = await this.store.getSlot();
        const checkpoint =
            (await this.store.getCheckpoint()) ?? (await this.initCheckpoint());
        if (!checkpoint && this.hasSeenCheckpoint) {
            return this.stop('checkpoint-missing', 'no checkpoint stored');
        }
        if (!checkpoint) {
            return { kind: 'no-checkpoint' };
        }
        this.hasSeenCheckpoint = true;
        if (isReadByAnotherInstance(slot, read)) {
            return { kind: 'skipped' };
        }
        const health = await this.checkReplicationHealth(
            slot,
            checkpoint,
            read.checkReplication,
        );
        if (health.kind !== 'readable') {
            return health;
        }
        const storedCheckpoint = await this.publishStreamStart(checkpoint);
        if (!storedCheckpoint) {
            return { kind: 'another-instance' };
        }
        if (read.kind === 'wake' && hasReadPast(checkpoint, read.revision)) {
            return { kind: 'nothing-new' };
        }
        return this.readAndCommit(
            storedCheckpoint,
            health.eventsTableOid,
            read,
        );
    }

    private async readAndCommit(
        checkpoint: Checkpoint,
        eventsTableOid: string,
        read: ReadRequest,
    ): Promise<CycleResult> {
        try {
            const result = await this.read(checkpoint, eventsTableOid);
            if (result.kind === 'nothing-new') {
                return { kind: 'nothing-new' };
            }
            if (result.kind === 'advance') {
                const written = await this.store.compareAndSetCheckpoint(
                    checkpoint,
                    result.checkpoint,
                );
                if (!written) {
                    return { kind: 'another-instance' };
                }
                lateCommitsCounter.inc(result.lateCommits);
                for (const {
                    events,
                    secondsSinceCommit,
                } of result.transactions) {
                    changesReadCounter.inc(events.length);
                    readDelayHistogram
                        .labels({ trigger: read.kind })
                        .observe(secondsSinceCommit);
                }
            }
            // Move the slot after the checkpoint write, or it could pass events
            // no checkpoint recorded.
            const nextPosition =
                result.kind === 'advance'
                    ? result.checkpoint.position
                    : checkpoint.position;
            await this.store.advanceSlot(nextPosition);
            const readAgain = result.kind === 'advance' && result.readAgain;
            return readAgain ? { kind: 'committed' } : { kind: 'nothing-new' };
        } catch (error) {
            if (error instanceof UndecodableRecordError) {
                return this.stop(
                    'undecodable-record',
                    `record at ${error.position}: ${error.message}, checkpoint at ${checkpoint.position}`,
                    error,
                );
            }
            if (error.code === OBJECT_IN_USE) {
                return { kind: 'another-instance' };
            }
            throw error;
        }
    }

    private async initCheckpoint(): Promise<Checkpoint | undefined> {
        const start = await this.store.initializeCheckpoint(this.now());
        if (start) {
            checkpointsCreatedCounter.inc();
            this.logger.warn(
                `CDC starting at ${start}: no checkpoint was stored`,
            );
        }
        return this.store.getCheckpoint();
    }

    private async checkReplicationHealth(
        slot: SlotStatus,
        checkpoint: Checkpoint,
        checkReplication: boolean,
    ): Promise<CycleResult | ReadableTarget> {
        const slotLoss = lossReasonBySlotState[slot.state];
        if (slotLoss) {
            const slotName = await this.store.getSlotName();
            return this.stop(
                slotLoss,
                `${slotName}, checkpoint at ${checkpoint.position}`,
            );
        }
        if (
            slot.position !== null &&
            isLsnAfter(slot.position, checkpoint.position)
        ) {
            return this.stop(
                'slot-ahead',
                `slot at ${slot.position}, checkpoint at ${checkpoint.position}`,
            );
        }
        if (checkReplication || this.eventsTableOid === undefined) {
            const publication = await this.store.getPublication();
            if (publication.state !== 'valid') {
                const publicationName = await this.store.getPublicationName();
                return this.stop(
                    'publication-missing',
                    `${publicationName}, checkpoint at ${checkpoint.position}`,
                );
            }
            this.eventsTableOid = publication.eventsTableOid;
        }
        return { kind: 'readable', eventsTableOid: this.eventsTableOid };
    }

    private stop(
        reason: PositionLossReason,
        detail: string,
        error?: Error,
    ): CycleResult {
        this.logLoss(reason, detail, error);
        return { kind: 'stopped', reason };
    }

    // afterXid is taken once the new stream start exists. A transaction with a
    // lower id can commit below it while still counting as running. So a table
    // read would miss that transaction.
    private async publishStreamStart(
        checkpoint: Checkpoint,
    ): Promise<Checkpoint | undefined> {
        const pending = checkpoint.pendingStreamStart;
        if (
            !pending ||
            !(await this.store.haveTransactionsBeforeEnded(pending.afterXid))
        ) {
            return checkpoint;
        }
        const published = {
            ...omitKeys(checkpoint, 'pendingStreamStart'),
            streamStart: pending.position,
        };
        const written = await this.store.compareAndSetCheckpoint(
            checkpoint,
            published,
        );
        if (!written) {
            return undefined;
        }
        const waitMs = Math.max(0, this.now() - pending.storedAt);
        streamStartWaitHistogram.observe(waitMs / 1000);
        return published;
    }

    private logLoss(
        reason: PositionLossReason,
        detail: string,
        error?: Error,
    ): void {
        positionsLostCounter.labels({ reason }).inc();
        const message = `CDC lost its position (${reason}): ${detail}. Turn the flag off until the slot is dropped, then turn it back on.`;
        this.logger.warn(message, error);
    }

    private async read(
        checkpoint: Checkpoint,
        eventsTableOid: string,
    ): Promise<ReadResult> {
        const walFlushLsn = parseLsn(await this.store.getWalFlushLsn());
        const checkpointPosition = parseLsn(checkpoint.position);
        const isFarBehind = walFlushLsn - checkpointPosition > peekStepBytes;
        const stepEnd = checkpointPosition + peekStepBytes;
        const changes = await this.store.peekChanges(
            isFarBehind ? formatLsn(stepEnd) : undefined,
        );
        const transactions = this.decoder.decode(changes, eventsTableOid);
        if (transactions.length > 0) {
            return this.applyTransactions(checkpoint, transactions);
        }
        // Empty bounded peeks cover everything before the bound. Open
        // transactions still come out whole on commit, since the slot keeps its
        // restart point behind them.
        if (isFarBehind) {
            return {
                kind: 'advance',
                checkpoint: { ...checkpoint, position: formatLsn(stepEnd) },
                lateCommits: 0,
                transactions: [],
                readAgain: true,
            };
        }
        // An empty peek covers everything that started before the flush
        // position read before it, so the checkpoint can move there. The slot
        // holds back WAL from every table, so it has to move even when `events`
        // is quiet.
        if (walFlushLsn - parseLsn(checkpoint.position) >= walSegmentSize) {
            return {
                kind: 'advance',
                checkpoint: {
                    ...checkpoint,
                    position: formatLsn(walFlushLsn),
                },
                lateCommits: 0,
                transactions: [],
                readAgain: false,
            };
        }
        return { kind: 'nothing-new' };
    }

    private applyTransactions(
        checkpoint: Checkpoint,
        transactions: CommittedTransaction[],
    ): ReadResult {
        const checkpointPosition = parseLsn(checkpoint.position);
        let position = checkpointPosition;
        let maxEventId = checkpoint.maxEventId;
        let lateCommits = 0;
        const applied: CommittedTransaction[] = [];
        for (const transaction of transactions) {
            const end = parseLsn(transaction.commitLsn);
            if (end <= checkpointPosition) {
                continue;
            }
            const maxEventIdBefore = maxEventId;
            if (
                maxEventIdBefore !== null &&
                transaction.events.some(({ id }) => id < maxEventIdBefore)
            ) {
                lateCommits++;
            }
            for (const { id } of transaction.events) {
                maxEventId = Math.max(maxEventId ?? id, id);
            }
            applied.push(transaction);
            position = end;
        }
        if (position === checkpointPosition) {
            return { kind: 'advance-slot-only' };
        }
        return {
            kind: 'advance',
            checkpoint: {
                ...checkpoint,
                position: formatLsn(position),
                maxEventId,
            },
            lateCommits,
            transactions: applied,
            readAgain: true,
        };
    }
}
