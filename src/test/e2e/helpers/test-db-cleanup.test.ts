import { spawnSync } from 'node:child_process';
import { createTestDbName, dropAbandonedTestDbs } from './test-db-cleanup.js';

const prefix = 'testdb_';

const createFakeClient = (databases: string[]) => ({
    query: async (sql: string) => {
        const [, dropped] = sql.match(/^DROP DATABASE (\w+)/) ?? [];
        if (dropped) {
            databases.splice(databases.indexOf(dropped), 1);
        }
        return { rows: databases.map((datname) => ({ datname })) };
    },
});

test('drops only databases whose run has exited', async () => {
    const deadPid = spawnSync(process.execPath, ['-e', '']).pid;
    const liveRunDb = createTestDbName(prefix, 'live');
    const databases = [
        liveRunDb,
        `${prefix}${deadPid}_dead`,
        `${prefix}withoutpid`,
    ];

    await dropAbandonedTestDbs(createFakeClient(databases), prefix);

    expect(databases).toEqual([liveRunDb]);
});
