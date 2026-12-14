import { type SlotChange, CdcDecoder } from './cdc-decoder.js';

const eventsTableOid = '16384';

const change = (
    tag: string,
    position: string,
    id?: string,
    secondsSinceCommit: number | null = null,
): SlotChange => ({
    position,
    tag,
    relation: id ? eventsTableOid : null,
    id: id ?? null,
    secondsSinceCommit,
});

test('only returns committed transactions', () => {
    const transactions = new CdcDecoder().decode(
        [
            change('B', '0/100'),
            change('I', '0/110', '1'),
            change('C', '0/120', undefined, 2.5),
            change('B', '0/130'),
            change('I', '0/140', '2'),
        ],
        eventsTableOid,
    );

    expect(transactions).toEqual([
        { commitLsn: '0/120', secondsSinceCommit: 2.5, events: [{ id: 1 }] },
    ]);
});
