import postgresPkg from 'pg';
const { Client } = postgresPkg;
import { migrateDb } from './migrator.js';
import { getDbConfig } from './test/e2e/helpers/database-config.js';
import { testDbPrefix } from './test/e2e/helpers/database-init.js';
import {
    createTestDbName,
    dropAbandonedTestDbs,
} from './test/e2e/helpers/test-db-cleanup.js';
import type { IUnleashConfig } from './lib/types/option.js';
import { installPromLastWins } from './test/prom-last-wins.js';

const legacyTemplateDbName = 'unleash_template_db';

let initializationPromise: Promise<void> | null = null;

const initializeTemplateDb = (db: IUnleashConfig['db']): Promise<void> => {
    if (!initializationPromise) {
        initializationPromise = (async () => {
            const testDBTemplateName = process.env.TEST_DB_TEMPLATE_NAME;

            if (!testDBTemplateName) {
                throw new Error(
                    'Env variable TEST_DB_TEMPLATE_NAME is not set',
                );
            }
            const client = new Client(db);
            await client.connect();
            console.log(`Initializing template database ${testDBTemplateName}`);
            await dropAbandonedTestDbs(client, testDbPrefix);
            await client.query(
                `DROP DATABASE IF EXISTS ${legacyTemplateDbName}`,
            );
            await client.query(`DROP DATABASE IF EXISTS ${testDBTemplateName}`);
            await client.query(`CREATE DATABASE ${testDBTemplateName}`);
            await client.end();
            await migrateDb({
                db: { ...db, database: testDBTemplateName },
            });
            console.log(`Template database ${testDBTemplateName} migrated`);
        })();
    }
    return initializationPromise;
};

export default async function globalSetup() {
    // globalSetup runs once per vitest project in the shared main process;
    // its imports re-execute app modules that register prom-client metrics.
    installPromLastWins();
    process.env.TZ = 'UTC';
    process.env.TEST_DB_TEMPLATE_NAME = createTestDbName(
        testDbPrefix,
        'template',
    );
    await initializeTemplateDb(getDbConfig());
}
