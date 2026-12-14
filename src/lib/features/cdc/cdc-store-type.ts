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

export type Checkpoint = {
    position: string;
    maxEventId: number | null;
    streamStart?: string;
    pendingStreamStart?: {
        position: string;
        afterXid: string;
        storedAt: number;
    };
};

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
    getSlot(): Promise<SlotStatus>;
    peekChanges(uptoLsn?: string): Promise<SlotChange[]>;
    advanceSlot(position: string): Promise<void>;
    getWalFlushLsn(): Promise<string>;
    haveTransactionsBeforeEnded(xid: string): Promise<boolean>;
    getCheckpoint(): Promise<Checkpoint | undefined>;
    initializeCheckpoint(storedAt: number): Promise<string | undefined>;
    compareAndSetCheckpoint(
        expected: Checkpoint,
        next: Checkpoint,
    ): Promise<boolean>;
    deleteCheckpoint(): Promise<void>;
}
