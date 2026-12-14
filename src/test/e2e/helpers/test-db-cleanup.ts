export const createTestDbName = (prefix: string, suffix: string) =>
    `${prefix}${process.pid}_${suffix}`;

const isRunning = (pid: number) => {
    try {
        process.kill(pid, 0);
        return true;
    } catch (error) {
        return (error as NodeJS.ErrnoException).code === 'EPERM';
    }
};

export const dropAbandonedTestDbs = async (
    client: {
        query: (sql: string) => Promise<{ rows: { datname: string }[] }>;
    },
    prefix: string,
): Promise<void> => {
    const testDbPidPattern = new RegExp(`^${prefix}(\\d+)_`);
    const result = await client.query(
        `select datname from pg_database where datname like '${prefix}%';`,
    );
    for (const { datname } of result.rows) {
        const pid = datname.match(testDbPidPattern)?.[1];
        if (pid && isRunning(Number(pid))) {
            continue;
        }
        console.log(`Dropping test database ${datname}`);
        await client.query(`DROP DATABASE ${datname}`);
    }
};
