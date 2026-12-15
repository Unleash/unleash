import { startOfHour, subHours } from 'date-fns';
import dbInit, {
    type ITestDb,
} from '../../../../test/e2e/helpers/database-init.js';
import getLogger from '../../../../test/fixtures/no-logger.js';
import { DEFAULT_ENV } from '../../../server-impl.js';
import type { ProjectAccess } from '../../private-project/privateProjectStore.js';
import { ApplicationFlagsReadModel } from './application-flags-read-model.js';
import type { ApplicationFlagsQuery } from './application-flags-read-model.type.js';

let db: ITestDb;
let readModel: ApplicationFlagsReadModel;

const now = new Date();
const allProjects: ProjectAccess = { mode: 'all' };

const flagsOf = (
    query: Partial<ApplicationFlagsQuery> = {},
    access: ProjectAccess = allProjects,
) =>
    readModel.getApplicationFlags('web', access, {
        environment: DEFAULT_ENV,
        sortOrder: 'asc',
        limit: 25,
        offset: 0,
        ...query,
    });

const namesOf = async (...args: Parameters<typeof flagsOf>) =>
    (await flagsOf(...args)).flags.map(({ name }) => name);

beforeAll(async () => {
    db = await dbInit('application_flags_read_model', getLogger);
    readModel = new ApplicationFlagsReadModel(db.rawDatabase);

    await db.rawDatabase('projects').insert({ id: 'other', name: 'Other' });
    await db.rawDatabase('features').insert([
        { name: 'checkout', project: 'default' },
        { name: 'checkout-express', project: 'default' },
        { name: 'payments', project: 'default' },
        {
            name: 'old-flag',
            project: 'default',
            archived_at: now,
            stale: true,
        },
        { name: 'other-flag', project: 'other' },
    ]);
    const metric = {
        appName: 'web',
        featureName: 'checkout',
        environment: DEFAULT_ENV,
        timestamp: now,
        yes: 3,
        no: 1,
    };
    await db.stores.clientMetricsStoreV2.batchInsertMetrics([
        metric,
        { ...metric, timestamp: subHours(now, 5), yes: 1, no: 3 },
        { ...metric, environment: 'test', yes: 100, no: 0 },
        { ...metric, featureName: 'checkout-express', yes: 0, no: 10 },
        {
            ...metric,
            featureName: 'payments',
            timestamp: subHours(now, 5),
            yes: 50,
            no: 50,
        },
        { ...metric, featureName: 'old-flag', yes: 1, no: 0 },
        { ...metric, featureName: 'other-flag', yes: 7, no: 0 },
        // not listed: another application, too old, and a flag that is gone
        { ...metric, appName: 'backend-api', yes: 999, no: 999 },
        { ...metric, timestamp: subHours(now, 30), yes: 999, no: 999 },
        { ...metric, featureName: 'deleted-flag', yes: 999, no: 999 },
    ]);
});

afterAll(async () => {
    await db.destroy();
});

test('lists what the application evaluated in an environment in the last 24 hours', async () => {
    const { flags, total } = await flagsOf({
        sortBy: 'total',
        sortOrder: 'desc',
    });

    expect(total).toBe(5);
    expect(flags).toMatchObject([
        { name: 'payments', project: 'default', yes: 50, no: 50 },
        { name: 'checkout-express', yes: 0, no: 10 },
        {
            name: 'checkout',
            yes: 4,
            no: 4,
            lastSeenAt: startOfHour(now),
            archived: false,
            stale: false,
        },
        { name: 'other-flag', project: 'other', yes: 7, no: 0 },
        { name: 'old-flag', yes: 1, no: 0, archived: true, stale: true },
    ]);
});

test('adds up every environment when none is picked', async () => {
    const { flags } = await flagsOf({ environment: undefined });

    expect(flags[0]).toMatchObject({ name: 'checkout', yes: 104, no: 4 });
});

test('puts the flag reported longest ago first when asked', async () => {
    const names = await namesOf({ sortBy: 'lastSeenAt' });

    expect(names).toEqual([
        'payments',
        'checkout',
        'checkout-express',
        'old-flag',
        'other-flag',
    ]);
});

test('sorts by name when it cannot sort by what was asked', async () => {
    const names = await namesOf({ sortBy: 'constructor' });

    expect(names).toEqual([
        'checkout',
        'checkout-express',
        'old-flag',
        'other-flag',
        'payments',
    ]);
});

test('keeps SQL sent as the sort order out of the query', async () => {
    const names = await namesOf({
        sortOrder: 'desc; DROP TABLE features' as 'desc',
    });

    expect(names[0]).toBe('checkout');
});

test('finds the flags whose name matches the search, whatever the letter case', async () => {
    const { flags, total } = await flagsOf({ searchParams: ['CHECK'] });

    expect(flags.map(({ name }) => name)).toEqual([
        'checkout',
        'checkout-express',
    ]);
    expect(total).toBe(2);
});

test('counts every flag, whichever page is asked for', async () => {
    const secondPage = await flagsOf({ limit: 2, offset: 2 });
    const pastTheEnd = await flagsOf({ limit: 2, offset: 10 });

    expect(secondPage).toMatchObject({
        flags: [{ name: 'old-flag' }, { name: 'other-flag' }],
        total: 5,
    });
    expect(pastTheEnd).toEqual({ flags: [], total: 5 });
});

test('leaves out flags in projects the user cannot access', async () => {
    const { flags, total } = await flagsOf(
        {},
        { mode: 'limited', projects: ['default'] },
    );

    expect(total).toBe(4);
    expect(flags.map(({ name }) => name)).not.toContain('other-flag');
});
