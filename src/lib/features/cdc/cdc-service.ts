import type EventEmitter from 'node:events';
import {
    CONFIGURATION_LIMIT_EXCEEDED,
    DUPLICATE_OBJECT,
    INSUFFICIENT_PRIVILEGE,
    OBJECT_IN_USE,
    QUERY_CANCELED,
    UNIQUE_CONSTRAINT_VIOLATION,
} from '../../error/db-error.js';
import { UPDATE_REVISION } from '../feature-toggle/configuration-revision-service.js';
import type { Logger } from '../../logger.js';
import type { IFlagResolver, IUnleashConfig } from '../../types/index.js';
import { createCounter, createGauge } from '../../util/metrics/index.js';
import {
    type CdcConnector,
    type ReadRequest,
    type RepairPlan,
    safetyReadIntervalMs,
} from './cdc-connector.js';
import {
    type ICdcStore,
    type ServerSettings,
    type SlotStatus,
    slotStates,
} from './cdc-store-type.js';

const failureRetryIntervalMs = 10_000;
const maxCooldownMs = 30_000;
const cycleCooldownFactor = 3;
const setUpRetryIntervalMs = 60_000;
export const minServerVersionNum = 180000;
export const minAutoLogicalDecodingVersionNum = 190000;

export const disabledGracePeriodMs = 5000;

const teardownRecheckWindowMs = 2 * 60 * 1000;
const teardownRecheckIntervalMs = 10_000;

const slotStateGauge = createGauge({
    name: 'cdc_slot_state',
    help: 'State of this replication slot',
    labelNames: ['state'],
});

const retainedWalGauge = createGauge({
    name: 'cdc_retained_wal_bytes',
    help: 'Bytes of WAL retained on the server by this replication slot',
});
retainedWalGauge.set(Number.NaN);

const lagGauge = createGauge({
    name: 'cdc_lag_bytes',
    help: "Bytes of WAL that CDC hasn't committed yet",
});
lagGauge.set(Number.NaN);

const readinessStates = [
    'ready',
    'wal-level',
    'version',
    'insufficient-privilege',
    'no-free-slot',
    'timeout',
    'error',
] as const;

type Readiness = (typeof readinessStates)[number];

type NotReady = { reason: Exclude<Readiness, 'ready'>; message: string };

type SetUpResult =
    | { kind: 'ready' }
    | { kind: 'flag-off' }
    | ({ kind: 'not-ready'; error?: unknown } & NotReady);

const readinessGauge = createGauge({
    name: 'cdc_readiness',
    help: 'Whether CDC can run on this database',
    labelNames: ['state'],
});

const setReadinessMetric = (current: Readiness | null): void => {
    for (const state of readinessStates) {
        readinessGauge.labels({ state }).set(state === current ? 1 : 0);
    }
};

const setSlotMetrics = ({
    state,
    retainedBytes,
    lagBytes,
}: Pick<SlotStatus, 'retainedBytes' | 'lagBytes'> &
    Partial<Pick<SlotStatus, 'state'>>) => {
    for (const slotState of slotStates) {
        slotStateGauge
            .labels({ state: slotState })
            .set(slotState === state ? 1 : 0);
    }
    retainedWalGauge.set(retainedBytes ?? Number.NaN);
    lagGauge.set(lagBytes ?? Number.NaN);
};

const repairAttemptOutcomes = [
    'created',
    'exists',
    'timeout',
    'no-free-slot',
    'slot-in-use',
    'flag-off',
    'error',
] as const;

type RepairAttemptOutcome = (typeof repairAttemptOutcomes)[number];

// Experiment only. Used to tune the repair retry interval and the set-up
// timeout. Remove after the experiment phase.
const repairAttemptsCounter = createCounter({
    name: 'cdc_repair_attempts_total',
    help: 'Number of CDC repair attempts, by outcome',
    labelNames: ['outcome'],
});

for (const outcome of repairAttemptOutcomes) {
    repairAttemptsCounter.labels({ outcome }).inc(0);
}

const repairOutcomeBySqlState: Record<string, RepairAttemptOutcome> = {
    [QUERY_CANCELED]: 'timeout',
    [CONFIGURATION_LIMIT_EXCEEDED]: 'no-free-slot',
    [OBJECT_IN_USE]: 'slot-in-use',
};

const notReadyReasonBySqlState: Record<string, NotReady['reason']> = {
    [INSUFFICIENT_PRIVILEGE]: 'insufficient-privilege',
    [CONFIGURATION_LIMIT_EXCEEDED]: 'no-free-slot',
    [QUERY_CANCELED]: 'timeout',
};

const checkServerReadiness = ({
    walLevel,
    serverVersionNum,
}: ServerSettings): NotReady | undefined => {
    if (serverVersionNum < minServerVersionNum) {
        return {
            reason: 'version',
            message: 'needs PostgreSQL 18 or newer',
        };
    }
    // PostgreSQL 19 turns on logical decoding when the first logical slot is
    // created at wal_level=replica, so slot creation decides there.
    const decodesAtReplica =
        walLevel === 'replica' &&
        serverVersionNum >= minAutoLogicalDecodingVersionNum;
    if (walLevel !== 'logical' && !decodesAtReplica) {
        return {
            reason: 'wal-level',
            message: `wal_level is ${walLevel}; needs to be logical`,
        };
    }
    return undefined;
};

// Knex puts the failed SQL in front of the Postgres message.
const postgresMessage = (error: Error): string =>
    error.message.split(' - ').at(-1) ?? error.message;

type CdcStatus = 'unknown' | 'pending-drop' | 'dropped' | 'not-ready' | 'ready';

type TeardownRecheck = {
    startedAt: number;
    lastCheckedAt: number;
};

type DisabledPeriod = {
    startedAt: number;
    teardownRecheck?: TeardownRecheck;
};

export class CdcService {
    private readonly logger: Logger;

    private readonly flagResolver: IFlagResolver;

    private status: CdcStatus = 'unknown';

    private disabledPeriod?: DisabledPeriod;

    private retryAfter = 0;

    private lastWarning?: string;

    private latestRevision = 0;

    private readRevision = 0;

    private continuingReadKind?: ReadRequest['kind'];

    private nextSafetyReadAt = 0;

    private nextReplicationCheckAt = 0;

    private repairInFlight = false;

    constructor(
        private readonly store: ICdcStore,
        private readonly connector: CdcConnector,
        configurationRevisionService: EventEmitter,
        private readonly now: () => number,
        {
            getLogger,
            flagResolver,
        }: Pick<IUnleashConfig, 'getLogger' | 'flagResolver'>,
    ) {
        this.logger = getLogger('cdc/cdc-service.ts');
        this.flagResolver = flagResolver;
        configurationRevisionService.on(UPDATE_REVISION, (revision: number) => {
            this.latestRevision = revision;
        });
    }

    async tick(): Promise<void> {
        const cdcEnabled = this.flagResolver.isEnabled('cdcEnabled');
        if (cdcEnabled) {
            this.disabledPeriod = undefined;
        } else if (!this.disabledPeriod) {
            this.retryAfter = 0;
        }
        if (this.now() < this.retryAfter) {
            return;
        }
        if (cdcEnabled) {
            if (this.status === 'ready' && !this.isReadDue()) {
                return;
            }
            if (this.status !== 'ready') {
                this.status = 'not-ready';
            }
            await this.tickWhenEnabled();
        } else {
            this.disabledPeriod ??= { startedAt: this.now() };
            this.connector.forgetSeenCheckpoint();
            setReadinessMetric(null);
            await this.tickWhenDisabled(this.disabledPeriod);
        }
        await this.refreshMetrics();
    }

    private async tickWhenDisabled(
        disabledPeriod: DisabledPeriod,
    ): Promise<void> {
        if (this.status === 'pending-drop') {
            if (
                this.now() - disabledPeriod.startedAt >=
                disabledGracePeriodMs
            ) {
                await this.teardown(disabledPeriod);
            }
            return;
        }
        if (this.status === 'dropped') {
            const recheck = disabledPeriod.teardownRecheck;
            if (!recheck || !this.isTeardownRecheckDue(recheck)) {
                return;
            }
            recheck.lastCheckedAt = this.now();
        }
        await this.checkRemainingResources();
    }

    private isTeardownRecheckDue(recheck: TeardownRecheck): boolean {
        const now = this.now();
        return (
            now - recheck.startedAt < teardownRecheckWindowMs &&
            now - recheck.lastCheckedAt >= teardownRecheckIntervalMs
        );
    }

    private async checkRemainingResources(): Promise<void> {
        try {
            // A running repair could still create a slot after this check,
            // so stay off until it finishes.
            const repairWasInFlight = this.repairInFlight;
            const hasRemainingResources = await this.hasRemainingResources();
            this.status =
                hasRemainingResources || repairWasInFlight
                    ? 'pending-drop'
                    : 'dropped';
        } catch (error) {
            this.status = 'unknown';
            this.warnIfChanged(
                "couldn't check for its slot and publication",
                error,
            );
            this.applyFailureBackoff();
        }
    }

    private async hasRemainingResources(): Promise<boolean> {
        // No resources exist below the minimum version, and before PostgreSQL
        // 15 the catalog lacks the columns these queries need.
        if (
            (await this.store.getServerSettings()).serverVersionNum <
            minServerVersionNum
        ) {
            return false;
        }
        const checkpoint = await this.store.getCheckpoint();
        const slot = await this.store.getSlot();
        const publication = await this.store.getPublication();
        return (
            Boolean(checkpoint) ||
            slot.state !== 'missing' ||
            publication.state !== 'missing'
        );
    }

    private async tickWhenEnabled(): Promise<void> {
        if (this.status === 'not-ready' && !(await this.ensureReady())) {
            return;
        }
        await this.runConnectorCycle();
    }

    private async ensureReady(): Promise<boolean> {
        const setupResult = await this.setUp();
        if (setupResult.kind === 'flag-off') {
            return false;
        }
        if (setupResult.kind === 'not-ready') {
            setReadinessMetric(setupResult.reason);
            this.warnIfChanged(
                `is on but not ready: ${setupResult.message}`,
                setupResult.error,
            );
            this.retryAfter = this.now() + setUpRetryIntervalMs;
            return false;
        }
        setReadinessMetric('ready');
        this.status = 'ready';
        return true;
    }

    private isReadDue(): boolean {
        return (
            this.continuingReadKind !== undefined ||
            this.latestRevision > this.readRevision ||
            this.now() >= this.nextSafetyReadAt
        );
    }

    private nextRead(revision: number): ReadRequest {
        const now = this.now();
        const checkReplication = now >= this.nextReplicationCheckAt;
        const startsWake =
            revision > this.readRevision && now < this.nextSafetyReadAt;
        const isWake =
            this.continuingReadKind === undefined
                ? startsWake
                : this.continuingReadKind === 'wake';
        if (isWake) {
            return { kind: 'wake', revision, checkReplication };
        }
        return {
            kind: 'safety',
            continuing: this.continuingReadKind === 'safety',
            checkReplication,
        };
    }

    private async runConnectorCycle(): Promise<void> {
        const startedAt = this.now();
        const revision = this.latestRevision;
        const read = this.nextRead(revision);
        try {
            const result = await this.connector.runCycle(read);
            switch (result.kind) {
                case 'committed':
                case 'nothing-new':
                    this.lastWarning = undefined;
                    this.applyCooldown(startedAt);
                    if (read.checkReplication) {
                        this.nextReplicationCheckAt =
                            this.now() + safetyReadIntervalMs;
                    }
                    // A committed read can stop at the batch limit or step
                    // bound, so only clear triggers when a read finds nothing
                    // new.
                    if (result.kind === 'committed') {
                        this.continuingReadKind = read.kind;
                        break;
                    }
                    this.continuingReadKind = undefined;
                    this.readRevision = revision;
                    // Set when the read ends, so this instance's own slot
                    // release is a full interval old (past recentReadWindowMs)
                    // by its next fresh safety read.
                    this.nextSafetyReadAt = this.now() + safetyReadIntervalMs;
                    break;
                case 'skipped':
                    this.continuingReadKind = undefined;
                    this.nextSafetyReadAt = this.now() + safetyReadIntervalMs;
                    break;
                case 'repaired':
                    this.lastWarning = undefined;
                    break;
                case 'another-instance':
                    this.applyFailureBackoff();
                    break;
                case 'no-checkpoint':
                    this.status = 'not-ready';
                    break;
                case 'repair-needed':
                    void this.repair(result.plan);
                    break;
                case 'repairing':
                    break;
            }
        } catch (error) {
            this.warnIfChanged(
                `couldn't read: ${postgresMessage(error)}`,
                error,
            );
            this.applyFailureBackoff();
            this.applyCooldown(startedAt);
        }
    }

    private applyCooldown(startedAt: number): void {
        const now = this.now();
        const wait = Math.min(
            maxCooldownMs,
            cycleCooldownFactor * (now - startedAt),
        );
        this.retryAfter = Math.max(this.retryAfter, now + wait);
    }

    private async setUp(): Promise<SetUpResult> {
        try {
            const settings = await this.store.getServerSettings();
            const notReady = checkServerReadiness(settings);
            if (notReady) {
                return { kind: 'not-ready', ...notReady };
            }
            await this.store.checkReplicationPrivilege();
            const checkpoint = await this.store.getCheckpoint();
            const slot = await this.store.getSlot();
            const publication = await this.store.getPublication();
            const needsInitialSetup = !checkpoint && slot.state === 'missing';
            // The flag might turn off while setup is reading, so bail out
            // before creating anything that cleanup could miss.
            if (!this.flagResolver.isEnabled('cdcEnabled')) {
                return { kind: 'flag-off' };
            }
            if (needsInitialSetup) {
                if (publication.state !== 'valid') {
                    await this.createUnlessExists(() =>
                        this.store.createPublication(),
                    );
                }
                await this.createUnlessExists(() => this.store.createSlot());
            }
            if (settings.maxSlotWalKeepSize === '-1') {
                this.warnIfChanged(
                    'started with max_slot_wal_keep_size at -1 (no limit), so an unread slot can fill the disk',
                );
            }
            return { kind: 'ready' };
        } catch (error) {
            return {
                kind: 'not-ready',
                reason: notReadyReasonBySqlState[error.code] ?? 'error',
                message: postgresMessage(error),
                error,
            };
        }
    }

    private async repair({
        repairAfterLsn,
        hasValidPublication,
    }: RepairPlan): Promise<void> {
        if (this.repairInFlight) {
            return;
        }
        this.repairInFlight = true;
        let outcome: RepairAttemptOutcome = 'error';
        try {
            await this.store.dropStaleSlot(repairAfterLsn);
            if (!this.flagResolver.isEnabled('cdcEnabled')) {
                outcome = 'flag-off';
                return;
            }
            if (!hasValidPublication) {
                await this.createUnlessExists(() =>
                    this.store.createPublication(),
                );
            }
            const created = await this.createUnlessExists(() =>
                this.store.createSlot(),
            );
            outcome = created ? 'created' : 'exists';
        } catch (error) {
            outcome = repairOutcomeBySqlState[error.code] ?? 'error';
            // Another pod reading the old slot can hold it briefly. The next
            // retry will drop it.
            if (error.code !== OBJECT_IN_USE) {
                this.warnIfChanged(
                    `couldn't repair: ${postgresMessage(error)}`,
                    error,
                );
            }
        } finally {
            repairAttemptsCounter.labels({ outcome }).inc();
            this.repairInFlight = false;
        }
    }

    private async createUnlessExists(
        create: () => Promise<void>,
    ): Promise<boolean> {
        try {
            await create();
            return true;
        } catch (error) {
            const exists =
                error.code === DUPLICATE_OBJECT ||
                error.code === UNIQUE_CONSTRAINT_VIOLATION;
            if (!exists) {
                throw error;
            }
            return false;
        }
    }

    private async teardown(disabledPeriod: DisabledPeriod): Promise<void> {
        const repairWasInFlight = this.repairInFlight;
        try {
            await this.store.dropSlot();
            await this.dropPublicationIfOwned();
            await this.store.deleteCheckpoint();
            // A running repair could still create a slot after this drop, so
            // stay off and drop again on the next tick.
            this.status = repairWasInFlight ? 'pending-drop' : 'dropped';
            // Post-drop rechecks run for a fixed window from the first cleanup
            // in an off period, so a pod still seeing the flag on can't keep
            // extending it.
            const now = this.now();
            disabledPeriod.teardownRecheck = {
                startedAt: disabledPeriod.teardownRecheck?.startedAt ?? now,
                lastCheckedAt: now,
            };
            setSlotMetrics({
                state: 'missing',
                retainedBytes: null,
                lagBytes: null,
            });
            if (this.status === 'dropped') {
                this.logger.info('CDC is off and dropped its replication slot');
            }
        } catch (error) {
            if (error.code !== OBJECT_IN_USE) {
                this.warnIfChanged(
                    "couldn't drop its slot and publication",
                    error,
                );
            }
            this.applyFailureBackoff();
        }
    }

    private async dropPublicationIfOwned(): Promise<void> {
        try {
            await this.store.dropPublication();
        } catch (error) {
            if (error.code !== INSUFFICIENT_PRIVILEGE) {
                throw error;
            }
            this.logger.warn(
                "CDC couldn't drop its publication because it belongs to another role",
                error,
            );
        }
    }

    private async refreshMetrics(): Promise<void> {
        if (this.status === 'unknown' || this.status === 'dropped') {
            return;
        }
        try {
            setSlotMetrics(await this.store.getSlot());
        } catch {
            setSlotMetrics({ retainedBytes: null, lagBytes: null });
        }
    }

    private applyFailureBackoff(): void {
        this.retryAfter = this.now() + failureRetryIntervalMs;
    }

    private warnIfChanged(problem: string, error?: unknown): void {
        if (problem === this.lastWarning) {
            return;
        }
        this.lastWarning = problem;
        this.logger.warn(`CDC ${problem}`, error);
    }
}
