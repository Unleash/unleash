import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const flagged = {
    reduce: `rows.reduce((acc, r) => { acc[r.name] = r; return acc; }, {});`,
    reduceCast: `rows.reduce((acc) => acc, {} as Record<string, number>);`,
    reduceTypeArgument: `rows.reduce<Record<string, number>>((acc) => acc, {});`,
    typedRecord: `const m: Record<string, number[]> = {};`,
    typedIndexSignature: `const s: { [k: string]: number } = {};`,
    optionalRecord: `const o: Record<string, number> | undefined = {};`,
    castRecord: `const c = {} as Record<string, number>;`,
    classField: `(class { seen: Record<string, object> = {}; });`,
    defaultParameter: `((enabledIn: Record<string, boolean> = {}) => enabledIn)();`,
};

const notFlagged = {
    nullPrototype: `rows.reduce<Record<string, number>>((acc) => acc, Object.create(null));`,
    structInitial: `rows.reduce((acc) => acc, { count: 0 });`,
    numericKeys: `const n: Record<number, string> = {};`,
    untyped: `const u = {};`,
    dictionaryProperty: `const p: { byName?: Record<string, number> } = {};`,
};

test('flags plain objects used as string-keyed dictionaries', () => {
    const cases = Object.entries({ ...flagged, ...notFlagged });
    const dir = mkdtempSync(join(tmpdir(), 'dictionary-objects-'));
    try {
        writeFileSync(
            join(dir, 'biome.json'),
            JSON.stringify({
                root: true,
                plugins: [join(import.meta.dirname, 'dictionary-objects.grit')],
                linter: { rules: { recommended: false } },
            }),
        );
        writeFileSync(
            join(dir, 'cases.ts'),
            ['declare const rows: any;', ...cases.map(([, code]) => code)].join(
                '\n',
            ),
        );
        const { summary, diagnostics } = JSON.parse(
            spawnSync(
                join(import.meta.dirname, 'node_modules/.bin/biome'),
                ['lint', '--reporter=json', 'cases.ts'],
                { cwd: dir, encoding: 'utf8' },
            ).stdout,
        );

        // A plugin that fails at runtime reports an info and matches nothing.
        expect(summary.infos).toBe(0);
        expect(
            diagnostics.map(
                ({ location }) => cases[location.start.line - 2][0],
            ),
        ).toEqual(Object.keys(flagged));
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
