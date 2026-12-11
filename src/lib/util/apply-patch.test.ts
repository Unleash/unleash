import type { Operation } from 'fast-json-patch';
import BadDataError from '../error/bad-data-error.js';
import { applyPatch } from './apply-patch.js';

const globalsUnchanged = () =>
    (({}) as any).extra === undefined &&
    (Object as any).extra === undefined &&
    Array.prototype.slice.call === Function.prototype.call &&
    Object.prototype.toString.call === Function.prototype.call;

afterEach(() => {
    delete (Object.prototype as any).extra;
    delete (Object as any).extra;
    delete (Array.prototype.slice as any).call;
    delete (Object.prototype.toString as any).call;
});

test.each<[string, Operation[]]>([
    [
        'copy from a key the document does not hold, then write two levels below it',
        [
            { op: 'copy', from: '/0/constructor', path: '/1' },
            { op: 'add', path: '/1/prototype/extra', value: 'yes' },
        ],
    ],
    [
        'copy from a key the document does not hold, then write below it',
        [
            { op: 'copy', from: '/0/constructor', path: '/1' },
            { op: 'add', path: '/1/extra', value: 'yes' },
        ],
    ],
    [
        'copy from an array key that is not an index, then write below it',
        [
            { op: 'copy', from: '/slice', path: '/1' },
            { op: 'add', path: '/1/call', value: 'x' },
        ],
    ],
    [
        'step through an array key that is not an index',
        [{ op: 'add', path: '/slice/call', value: 'x' }],
    ],
    [
        'step through an object key the document does not hold',
        [{ op: 'add', path: '/0/toString/call', value: 'x' }],
    ],
])('rejects a patch that would %s', (_, operations) => {
    expect(() => applyPatch([{ name: 'v1' }], operations)).toThrow(
        BadDataError,
    );
    expect(globalsUnchanged()).toBe(true);
});

test.each<[string, unknown, Operation[], unknown]>([
    [
        'edits flag details',
        { name: 'f', description: 'old', stale: false },
        [
            { op: 'replace', path: '/stale', value: true },
            { op: 'replace', path: '/description', value: 'new' },
            { op: 'add', path: '/impressionData', value: true },
        ],
        {
            name: 'f',
            description: 'new',
            stale: true,
            impressionData: true,
        },
    ],
    [
        'adds the first variant',
        [],
        [{ op: 'add', path: '/0', value: { name: 'red', weight: 1000 } }],
        [{ name: 'red', weight: 1000 }],
    ],
    [
        'edits, removes and appends variants',
        [
            { name: 'a', weight: 500 },
            { name: 'b', weight: 500 },
        ],
        [
            { op: 'remove', path: '/1' },
            { op: 'replace', path: '/0/name', value: 'renamed' },
            { op: 'add', path: '/-', value: { name: 'c', weight: 500 } },
        ],
        [
            { name: 'renamed', weight: 500 },
            { name: 'c', weight: 500 },
        ],
    ],
    [
        'copies and moves variants',
        [
            { name: 'a', weight: 500 },
            { name: 'b', weight: 500 },
        ],
        [
            { op: 'copy', from: '/0', path: '/2' },
            { op: 'replace', path: '/2/name', value: 'a-copy' },
            { op: 'move', from: '/2', path: '/0' },
        ],
        [
            { name: 'a-copy', weight: 500 },
            { name: 'a', weight: 500 },
            { name: 'b', weight: 500 },
        ],
    ],
    [
        'guards a replace with a test',
        { name: 'f', stale: false },
        [
            { op: 'test', path: '/stale', value: false },
            { op: 'replace', path: '/stale', value: true },
        ],
        { name: 'f', stale: true },
    ],
])('%s', (_, document, operations, expected) => {
    expect(applyPatch(document, operations).newDocument).toEqual(expected);
});

test.each<[string, Operation, string]>([
    [
        'a failing test operation',
        { op: 'test', path: '/stale', value: false },
        'Test operation failed',
    ],
    [
        'a __proto__ path',
        { op: 'add', path: '/__proto__', value: {} },
        'JSON-Patch: modifying `__proto__` or `constructor/prototype` prop is banned',
    ],
    [
        'a path through null',
        { op: 'add', path: '/title/x/y', value: 1 },
        "Cannot read properties of null (reading 'x')",
    ],
    [
        'a path below a missing value',
        { op: 'add', path: '/missing/overrides', value: [] },
        "Cannot set properties of undefined (setting 'overrides')",
    ],
])('rejects %s as bad data', (_, operation, message) => {
    const patch = () => applyPatch({ stale: true, title: null }, [operation]);

    expect(patch).toThrow(BadDataError);
    expect(patch).toThrow(message);
});

test('leaves the input document unchanged', () => {
    const flag = { stale: false };

    applyPatch(flag, [{ op: 'replace', path: '/stale', value: true }]);

    expect(flag).toEqual({ stale: false });
});

test('patches keys named like Object methods or containing a slash', () => {
    const strategy = { parameters: { toString: 'a', 'a/b': 'c' } };

    const { newDocument } = applyPatch(strategy, [
        { op: 'replace', path: '/parameters/toString', value: 'b' },
        { op: 'add', path: '/parameters/valueOf', value: 'd' },
        { op: 'replace', path: '/parameters/a~1b', value: 'e' },
    ]);

    expect(newDocument.parameters).toEqual({
        toString: 'b',
        valueOf: 'd',
        'a/b': 'e',
    });
});
