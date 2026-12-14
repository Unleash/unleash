import type { SlotChange } from './cdc-decoder.js';
import type {
    Checkpoint,
    ICdcStore,
    PublicationStatus,
    ServerSettings,
    SlotActivity,
    SlotStatus,
    SlotState,
} from './cdc-store-type.js';

type FakeSlot = { state: SlotState; position: string | null };

export const fakeEventsTableOid = '16384';

export const validPublication: PublicationStatus = {
    state: 'valid',
    eventsTableOid: fakeEventsTableOid,
};

export class FakeCdcStore implements ICdcStore {
    server: ServerSettings = {
        walLevel: 'logical',
        serverVersionNum: 180000,
        maxSlotWalKeepSize: '1GB',
    };

    slot?: FakeSlot;

    slotActivity: SlotActivity = { state: 'inactive', inactiveMs: null };

    publication: PublicationStatus = { state: 'missing' };

    checkpoint?: Checkpoint;

    walFlushLsn = '0/0';

    walInsertLsn = '0/0';

    hasOlderTransactions = false;

    calls: (keyof ICdcStore)[] = [];

    async getSlotName(): Promise<string> {
        return 'unleash_cdc_fake';
    }

    async getPublicationName(): Promise<string> {
        return 'unleash_cdc_fake';
    }

    async getServerSettings(): Promise<ServerSettings> {
        this.calls.push('getServerSettings');
        return this.server;
    }

    async checkReplicationPrivilege(): Promise<void> {
        this.calls.push('checkReplicationPrivilege');
    }

    async getPublication(): Promise<PublicationStatus> {
        this.calls.push('getPublication');
        return this.publication;
    }

    async createPublication(): Promise<void> {
        this.calls.push('createPublication');
        this.publication = validPublication;
    }

    async dropPublication(): Promise<void> {
        this.calls.push('dropPublication');
        this.publication = { state: 'missing' };
    }

    async createSlot(): Promise<void> {
        this.calls.push('createSlot');
        this.slot = { state: 'reserved', position: this.walInsertLsn };
    }

    async dropSlot(): Promise<void> {
        this.calls.push('dropSlot');
        this.slot = undefined;
    }

    async dropStaleSlot(): Promise<void> {
        this.calls.push('dropStaleSlot');
    }

    async getSlot(): Promise<SlotStatus> {
        this.calls.push('getSlot');
        return {
            state: this.slot?.state ?? 'missing',
            position: this.slot?.position ?? null,
            retainedBytes: this.slot ? 0 : null,
            lagBytes: this.slot ? 0 : null,
            activity: this.slotActivity,
        };
    }

    async peekChanges(): Promise<SlotChange[]> {
        this.calls.push('peekChanges');
        return [];
    }

    async advanceSlot(position: string): Promise<void> {
        this.calls.push('advanceSlot');
        if (this.slot) {
            this.slot.position = position;
        }
    }

    async getWalFlushLsn(): Promise<string> {
        this.calls.push('getWalFlushLsn');
        return this.walFlushLsn;
    }

    async getWalInsertLsn(): Promise<string> {
        this.calls.push('getWalInsertLsn');
        return this.walInsertLsn;
    }

    async assignTransactionId(): Promise<string> {
        this.calls.push('assignTransactionId');
        return '1';
    }

    async haveTransactionsBeforeEnded(): Promise<boolean> {
        this.calls.push('haveTransactionsBeforeEnded');
        return !this.hasOlderTransactions;
    }

    async getCheckpoint(): Promise<Checkpoint | undefined> {
        this.calls.push('getCheckpoint');
        return this.checkpoint;
    }

    async initializeCheckpoint(storedAt: number): Promise<string | undefined> {
        this.calls.push('initializeCheckpoint');
        if (!this.checkpoint && this.slot?.position) {
            this.checkpoint = {
                position: this.slot.position,
                maxEventId: null,
                pendingStreamStart: {
                    position: this.slot.position,
                    afterXid: '1',
                    storedAt,
                },
            };
            return this.slot.position;
        }
    }

    async compareAndSetCheckpoint(
        expected: Checkpoint,
        next: Checkpoint,
    ): Promise<boolean> {
        this.calls.push('compareAndSetCheckpoint');
        if (JSON.stringify(this.checkpoint) !== JSON.stringify(expected)) {
            return false;
        }
        this.checkpoint = next;
        return true;
    }

    async deleteCheckpoint(): Promise<void> {
        this.calls.push('deleteCheckpoint');
        this.checkpoint = undefined;
    }
}
