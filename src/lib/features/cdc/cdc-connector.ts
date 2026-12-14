import type { Logger } from '../../logger.js';
import { OBJECT_IN_USE, UNDEFINED_OBJECT } from '../../error/db-error.js';
import {
    createCounter,
    createGauge,
    createHistogram,
} from '../../util/metrics/index.js';
import {
    type CommittedTransaction,
    type CdcDecoder,
    formatLsn,
    isLsnAfter,
    parseLsn,
    UndecodableRecordError,
} from './cdc-decoder.js';
import {
    isRepairing,
    type ActiveCheckpoint,
    type RepairingCheckpoint,
    type Checkpoint,
    type ICdcStore,
    type SlotStatus,
    type PositionLossReason,
    positionLossReasons,
    type SlotState,
} from './cdc-store-type.js';
import { omitKeys } from '../../util/omit-keys.js';

export type RepairPlan = {
    repairAfterLsn: string;
    hasValidPublication: boolean;
};

export type ReadRequest = { checkReplication: boolean } & (
    | { kind: 'safety'; continuing: boolean }
    | { kind: 'wake'; revision: number }
);

export type CycleResult =
    | { kind: 'committed' }
    | { kind: 'nothing-new' }
    | { kind: 'skipped' }
    | { kind: 'repaired' }
    | { kind: 'another-instance' }
    | { kind: 'no-checkpoint' }
    | { kind: 'repair-needed'; plan: RepairPlan }
    | { kind: 'repairing' };

const walSegmentSize = 16n * 1024n * 1024n;

// If a slot is further behind than this, read in steps of this size. That way
// no single peek has to decode the whole backlog within its statement timeout.
export const peekStepBytes = 1024n * 1024n * 1024n;

export const safetyReadIntervalMs = 30_000;

const minRepairIntervalMs = 30_000;
const repairRetryIntervalMs = 10_000;

const lossReasonBySlotState: Partial<Record<SlotState, PositionLossReason>> = {
    missing: 'slot-missing',
    lost: 'slot-invalidated',
};

const changesReadCounter = createCounter({
    name: 'cdc_changes_read_total',
    help: 'Changes read, counted when the checkpoint commits',
});

const repairingGauge = createGauge({
    name: 'cdc_repairing',
    help: '1 while CDC is repairing a lost position, 0 otherwise',
});

const streamStartPendingGauge = createGauge({
    name: 'cdc_stream_start_pending',
    help: '1 while a new CDC stream start waits for older transactions to end, 0 otherwise',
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

const repairHistogram = createHistogram({
    name: 'cdc_repair_seconds',
    help: 'Seconds from claiming a repair of a lost CDC position to storing the repaired position, including the wait after a recent repair',
    buckets: [1, 2, 5, 10, 30, 60, 120, 300, 600, 1800, 3600],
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
          checkpoint: ActiveCheckpoint;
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
    private lastSeenCheckpoint?: Checkpoint;

    private eventsTableOid?: string;

    constructor(
        private readonly store: ICdcStore,
        private readonly decoder: CdcDecoder,
        private readonly logger: Logger,
        private readonly now: () => number,
    ) {}

    forgetSeenCheckpoint(): void {
        this.lastSeenCheckpoint = undefined;
        repairingGauge.set(0);
        streamStartPendingGauge.set(0);
    }

    async runCycle(read: ReadRequest): Promise<CycleResult> {
        // Read the slot before the checkpoint, or another instance advancing
        // both in between looks like the slot ran ahead.
        const slot = await this.store.getSlot();
        const checkpoint = await this.loadCheckpoint();
        if (!checkpoint) {
            return { kind: 'no-checkpoint' };
        }
        if (isRepairing(checkpoint)) {
            return this.advanceRepair(slot, checkpoint);
        }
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

    private async loadCheckpoint(): Promise<Checkpoint | undefined> {
        const stored = await this.store.getCheckpoint();
        const checkpoint = stored ?? (await this.initCheckpoint());
        const repairing = checkpoint !== undefined && isRepairing(checkpoint);
        const waitingToPublish =
            !repairing && checkpoint?.pendingStreamStart !== undefined;
        repairingGauge.set(repairing ? 1 : 0);
        streamStartPendingGauge.set(waitingToPublish ? 1 : 0);
        const held = this.lastSeenCheckpoint;
        const heldPositionLost =
            !stored &&
            held !== undefined &&
            (!checkpoint || isLsnAfter(checkpoint.position, held.position));
        if (heldPositionLost) {
            this.lastSeenCheckpoint = undefined;
            this.logLoss('checkpoint-missing', held, 'no checkpoint stored');
            return undefined;
        }
        if (checkpoint) {
            this.lastSeenCheckpoint = checkpoint;
        }
        return checkpoint;
    }

    private async readAndCommit(
        checkpoint: ActiveCheckpoint,
        eventsTableOid: string,
        read: ReadRequest,
    ): Promise<CycleResult> {
        let storedCheckpoint = checkpoint;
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
                this.lastSeenCheckpoint = result.checkpoint;
                storedCheckpoint = result.checkpoint;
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
                if (!read.checkReplication) {
                    // The cached table id goes stale when the events table is
                    // replaced and another instance repaired the publication.
                    this.eventsTableOid = undefined;
                    return this.runCycle({ ...read, checkReplication: true });
                }
                return this.claimRepair(
                    checkpoint,
                    'undecodable-record',
                    `record at ${error.position}: ${error.message}`,
                    error,
                );
            }
            if (error.code === UNDEFINED_OBJECT) {
                const slotLoss =
                    lossReasonBySlotState[(await this.store.getSlot()).state];
                if (slotLoss) {
                    return this.claimRepair(
                        storedCheckpoint,
                        slotLoss,
                        await this.store.getSlotName(),
                    );
                }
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
        checkpoint: ActiveCheckpoint,
        checkReplication: boolean,
    ): Promise<CycleResult | ReadableTarget> {
        if (checkReplication) {
            const walInsertLsn = await this.store.getWalInsertLsn();
            if (isLsnAfter(checkpoint.position, walInsertLsn)) {
                return this.claimRepair(
                    checkpoint,
                    'checkpoint-ahead',
                    `checkpoint at ${checkpoint.position} (epoch ${checkpoint.epoch ?? 0}), WAL at ${walInsertLsn}`,
                );
            }
        }
        if (lossReasonBySlotState[slot.state]) {
            // Re-read the slot. The first read happened before reading the
            // checkpoint, so another instance may have already finished a
            // repair since then. Claiming here would start a second epoch.
            const loss =
                lossReasonBySlotState[(await this.store.getSlot()).state];
            return loss
                ? this.claimRepair(
                      checkpoint,
                      loss,
                      await this.store.getSlotName(),
                  )
                : { kind: 'repaired' };
        }
        if (
            slot.position !== null &&
            isLsnAfter(slot.position, checkpoint.position)
        ) {
            return this.claimRepair(
                checkpoint,
                'slot-ahead',
                `slot at ${slot.position}, checkpoint at ${checkpoint.position}`,
            );
        }
        if (checkReplication || this.eventsTableOid === undefined) {
            const publication = await this.store.getPublication();
            if (publication.state !== 'valid') {
                return this.claimRepair(
                    checkpoint,
                    publication.state === 'invalid'
                        ? 'publication-changed'
                        : 'publication-missing',
                    await this.store.getPublicationName(),
                );
            }
            this.eventsTableOid = publication.eventsTableOid;
        }
        return { kind: 'readable', eventsTableOid: this.eventsTableOid };
    }

    private async claimRepair(
        checkpoint: ActiveCheckpoint,
        reason: PositionLossReason,
        detail: string,
        error?: Error,
    ): Promise<CycleResult> {
        // Read the current WAL position after the checkpoint, so any slot
        // created after this claim commits will start above it.
        const repairAfterLsn = await this.store.getWalInsertLsn();
        const now = this.now();
        const epoch = (checkpoint.epoch ?? 0) + 1;
        const claimed = await this.store.compareAndSetCheckpoint(checkpoint, {
            ...checkpoint,
            epoch,
            repairAfterLsn,
            claimedAt: now,
        });
        if (!claimed) {
            return { kind: 'another-instance' };
        }
        this.logLoss(reason, checkpoint, detail, error);
        return { kind: 'repairing' };
    }

    private async advanceRepair(
        slot: SlotStatus,
        checkpoint: RepairingCheckpoint,
    ): Promise<CycleResult> {
        const { repairAfterLsn } = checkpoint;
        const { state, position } = slot;
        // A slot with no position is still being created (by this instance or
        // another). We never drop it, so just wait.
        if (state !== 'missing' && position === null) {
            return { kind: 'repairing' };
        }
        const hasValidPublication =
            (await this.store.getPublication()).state === 'valid';
        const hasNewSlot =
            state !== 'lost' &&
            position !== null &&
            isLsnAfter(position, repairAfterLsn);
        if (hasNewSlot && hasValidPublication) {
            return this.completeRepair(checkpoint, position);
        }
        const walInsertLsn = await this.store.getWalInsertLsn();
        // Slots created before the publication was fixed must be replaced, and
        // a repairAfterLsn ahead of the server's WAL (like a restore from
        // another cluster) would keep the repair from ever finishing.
        if (hasNewSlot || isLsnAfter(repairAfterLsn, walInsertLsn)) {
            const moved = await this.store.compareAndSetCheckpoint(checkpoint, {
                ...checkpoint,
                repairAfterLsn: walInsertLsn,
            });
            return moved ? { kind: 'repairing' } : { kind: 'another-instance' };
        }
        const { repairedAt } = checkpoint;
        if (
            repairedAt !== undefined &&
            this.now() < repairedAt + minRepairIntervalMs
        ) {
            return { kind: 'repairing' };
        }
        const attemptedAt = this.now();
        const { repairAttemptedAt } = checkpoint;
        if (
            repairAttemptedAt !== undefined &&
            attemptedAt < repairAttemptedAt + repairRetryIntervalMs
        ) {
            return { kind: 'repairing' };
        }
        const wonAttempt = await this.store.compareAndSetCheckpoint(
            checkpoint,
            { ...checkpoint, repairAttemptedAt: attemptedAt },
        );
        if (!wonAttempt) {
            return { kind: 'repairing' };
        }
        return {
            kind: 'repair-needed',
            plan: { repairAfterLsn, hasValidPublication },
        };
    }

    // afterXid is taken once the new stream start exists. A transaction with a
    // lower id can commit below it while still counting as running. So a table
    // read would miss that transaction.
    private async publishStreamStart(
        checkpoint: ActiveCheckpoint,
    ): Promise<ActiveCheckpoint | undefined> {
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
        streamStartPendingGauge.set(0);
        const waitMs = Math.max(0, this.now() - pending.storedAt);
        streamStartWaitHistogram.observe(waitMs / 1000);
        return published;
    }

    private async completeRepair(
        checkpoint: RepairingCheckpoint,
        position: string,
    ): Promise<CycleResult> {
        const afterXid = await this.store.assignTransactionId();
        const repairedAt = this.now();
        const repaired = await this.store.compareAndSetCheckpoint(checkpoint, {
            ...omitKeys(checkpoint, 'repairAfterLsn', 'repairAttemptedAt'),
            position,
            repairedAt,
            pendingStreamStart: { position, afterXid, storedAt: repairedAt },
        });
        if (!repaired) {
            return { kind: 'another-instance' };
        }
        const repairMs = Math.max(0, repairedAt - checkpoint.claimedAt);
        repairHistogram.observe(repairMs / 1000);
        this.logger.info(
            `CDC resumed at ${position} (epoch ${checkpoint.epoch})`,
        );
        return { kind: 'repaired' };
    }

    private logLoss(
        reason: PositionLossReason,
        lost: Checkpoint,
        detail: string,
        error?: Error,
    ): void {
        positionsLostCounter.labels({ reason }).inc();
        const skippedSummary =
            reason === 'checkpoint-ahead'
                ? "Events up to the new position won't be read."
                : `Events between ${lost.position} (epoch ${lost.epoch ?? 0}) and the new position won't be read.`;
        const message = `CDC lost its position (${reason}): ${detail}. ${skippedSummary}`;
        this.logger.warn(message, error);
    }

    private async read(
        checkpoint: ActiveCheckpoint,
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
        checkpoint: ActiveCheckpoint,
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
