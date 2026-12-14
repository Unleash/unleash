export type DecodedEvent = { id: number };

export type CommittedTransaction = {
    commitLsn: string;
    secondsSinceCommit: number;
    events: DecodedEvent[];
};

export type SlotChange = {
    position: string;
    tag: string;
    relation: string | null;
    id: string | null;
    secondsSinceCommit: number | null;
};

export class UndecodableRecordError extends Error {
    constructor(
        readonly position: string,
        message: string,
    ) {
        super(message);
    }
}

export const formatLsn = (value: bigint): string =>
    `${(value >> 32n).toString(16).toUpperCase()}/${(value & 0xffffffffn).toString(16).toUpperCase()}`;

export const parseLsn = (value: string): bigint => {
    const [high, low] = value.split('/');
    return (BigInt(`0x${high}`) << 32n) | BigInt(`0x${low}`);
};

export const isLsnAfter = (position: string, other: string): boolean =>
    parseLsn(position) > parseLsn(other);

const decodeEvent = (
    { position, relation, id }: SlotChange,
    eventsTableOid: string,
): DecodedEvent => {
    if (relation !== eventsTableOid) {
        throw new UndecodableRecordError(
            position,
            'Unexpected publication relation',
        );
    }
    const eventId = Number(id);
    if (!id || !Number.isSafeInteger(eventId)) {
        throw new UndecodableRecordError(position, 'Invalid event id');
    }
    return { id: eventId };
};

export class CdcDecoder {
    decode(
        changes: SlotChange[],
        eventsTableOid: string,
    ): CommittedTransaction[] {
        const transactions: CommittedTransaction[] = [];
        let events: DecodedEvent[] = [];
        for (const change of changes) {
            if (change.tag === 'I') {
                events.push(decodeEvent(change, eventsTableOid));
            } else if (change.tag === 'C') {
                transactions.push({
                    commitLsn: change.position,
                    secondsSinceCommit: change.secondsSinceCommit ?? 0,
                    events,
                });
                events = [];
            }
        }
        return transactions;
    }
}
