import type { SlotChange } from './cdc-decoder.js';

export const slotStates = [
    'reserved',
    'extended',
    'unreserved',
    'lost',
    'unknown',
    'missing',
] as const;

export type SlotState = (typeof slotStates)[number];

export type SlotActivity =
    | { state: 'active' }
    | { state: 'inactive'; inactiveMs: number | null };

export type SlotStatus = {
    state: SlotState;
    position: string | null;
    retainedBytes: number | null;
    lagBytes: number | null;
    activity: SlotActivity;
};

export const positionLossReasons = [
    'slot-missing',
    'slot-invalidated',
    'slot-ahead',
    'publication-missing',
    'publication-changed',
    'checkpoint-missing',
    'checkpoint-ahead',
    'undecodable-record',
] as const;

export type PositionLossReason = (typeof positionLossReasons)[number];

type CheckpointBase = {
    position: string;
    maxEventId: number | null;
    epoch?: number;
    claimedAt?: number;
    repairedAt?: number;
    streamStart?: string;
    pendingStreamStart?: {
        position: string;
        afterXid: string;
        storedAt: number;
    };
};

export type ActiveCheckpoint = CheckpointBase & {
    repairAfterLsn?: undefined;
    repairAttemptedAt?: undefined;
};

export type RepairingCheckpoint = CheckpointBase & {
    epoch: number;
    claimedAt: number;
    repairAfterLsn: string;
    repairAttemptedAt?: number;
};

export type Checkpoint = ActiveCheckpoint | RepairingCheckpoint;

export const isRepairing = (
    checkpoint: Checkpoint,
): checkpoint is RepairingCheckpoint => checkpoint.repairAfterLsn !== undefined;

export type PublicationStatus =
    | { state: 'missing' }
    | { state: 'invalid' }
    | { state: 'valid'; eventsTableOid: string };

export type ServerSettings = {
    walLevel: string;
    serverVersionNum: number;
    maxSlotWalKeepSize: string | null;
};

export interface ICdcStore {
    getSlotName(): Promise<string>;
    getPublicationName(): Promise<string>;
    getServerSettings(): Promise<ServerSettings>;
    checkReplicationPrivilege(): Promise<void>;
    getPublication(): Promise<PublicationStatus>;
    createPublication(): Promise<void>;
    dropPublication(): Promise<void>;
    createSlot(): Promise<void>;
    dropSlot(): Promise<void>;
    dropStaleSlot(repairAfterLsn: string): Promise<void>;
    getSlot(): Promise<SlotStatus>;
    peekChanges(uptoLsn?: string): Promise<SlotChange[]>;
    advanceSlot(position: string): Promise<void>;
    getWalFlushLsn(): Promise<string>;
    getWalInsertLsn(): Promise<string>;
    assignTransactionId(): Promise<string>;
    haveTransactionsBeforeEnded(xid: string): Promise<boolean>;
    getCheckpoint(): Promise<Checkpoint | undefined>;
    initializeCheckpoint(storedAt: number): Promise<string | undefined>;
    compareAndSetCheckpoint(
        expected: Checkpoint,
        next: Checkpoint,
    ): Promise<boolean>;
    deleteCheckpoint(): Promise<void>;
}
