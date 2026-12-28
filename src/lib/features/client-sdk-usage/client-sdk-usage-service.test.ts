import { register } from '@prometheus-io/client';
import { subDays } from 'date-fns';
import type { Request } from 'express';
import { createTestConfig } from '../../../test/config/test-config.js';
import type { IAuthRequest } from '../../routes/unleash-types.js';
import { ApiUser } from '../../types/api-user.js';
import { ApiTokenType } from '../../types/model.js';
import { ClientSdkUsageService } from './client-sdk-usage-service.js';
import { FakeClientSdkUsageStore } from './fake-client-sdk-usage-store.js';

const now = new Date('2026-12-09T10:00:00Z');

const setup = (recordClientSdkUsageAppNameHeader = true) => {
    const store = new FakeClientSdkUsageStore();
    const service = new ClientSdkUsageService(
        { clientSdkUsageStore: store },
        createTestConfig({
            experimental: { flags: { recordClientSdkUsageAppNameHeader } },
        }),
    );
    return { store, service };
};

const { service } = setup();

const token = (environment: string, projects: string[], appName?: string) =>
    new ApiUser({
        tokenName: 'test',
        permissions: [],
        projects,
        environment,
        type: ApiTokenType.BACKEND,
        secret: 'secret',
        appName,
    });

const productionToken = token('production', ['b', 'a']);

const request = (headers: Record<string, string>): Request =>
    ({
        header: (name: string) => headers[name.toLowerCase()],
    }) as unknown as Request;

const authRequest = (
    headers: Record<string, string>,
    user: unknown = productionToken,
): IAuthRequest =>
    ({
        header: (name: string) => headers[name.toLowerCase()],
        user,
    }) as unknown as IAuthRequest;

const sdkHeaders = {
    'unleash-appname': 'checkout',
    'unleash-sdk': 'unleash-node-sdk:6.1.0',
    'unleash-client-spec': '5.2.0',
};

test('builds the key from the headers and the token', () => {
    expect(
        service.extractClientSdkUsage(
            request(sdkHeaders),
            productionToken,
            now,
        ),
    ).toEqual({
        environment: 'production',
        tokenProjects: ['a', 'b'],
        appName: 'checkout',
        sdkName: 'unleash-node-sdk',
        sdkVersion: '6.1.0',
        specVersion: '5.2.0',
        edgeSpecVersion: 'direct',
        lastSeen: now,
    });
});

test('missing headers are stored as none', () => {
    expect(
        service.extractClientSdkUsage(request({}), productionToken, now),
    ).toMatchObject({
        appName: 'none',
        sdkName: 'none',
        sdkVersion: 'none',
        specVersion: 'none',
    });
});

test('an SDK header without a version keeps the name', () => {
    expect(
        service.extractClientSdkUsage(
            request({ 'unleash-sdk': 'custom' }),
            productionToken,
            now,
        ),
    ).toMatchObject({ sdkName: 'custom', sdkVersion: 'none' });
});

test.each([
    'v5.2.0',
    '5.2',
    'abc',
])('a spec header "%s" is stored as invalid', (spec) => {
    expect(
        service.extractClientSdkUsage(
            request({ 'unleash-client-spec': spec }),
            productionToken,
            now,
        ),
    ).toMatchObject({ specVersion: 'invalid' });
});

test('the older x-unleash-appname header is read too', () => {
    expect(
        service.extractClientSdkUsage(
            request({ 'x-unleash-appname': 'legacy' }),
            productionToken,
            now,
        ),
    ).toMatchObject({ appName: 'legacy' });
});

test("an application token's app name is used instead of the header", () => {
    expect(
        service.extractClientSdkUsage(
            request(sdkHeaders),
            token('production', ['a'], 'payments'),
            now,
        ),
    ).toMatchObject({ appName: 'payments' });
});

test('with the app name header flag off, only the token names the app', () => {
    const { service: headerOff } = setup(false);

    expect(
        headerOff.extractClientSdkUsage(
            request(sdkHeaders),
            productionToken,
            now,
        ),
    ).toMatchObject({
        appName: 'none',
    });
    expect(
        headerOff.extractClientSdkUsage(
            request(sdkHeaders),
            token('production', ['a'], 'payments'),
            now,
        ),
    ).toMatchObject({ appName: 'payments' });
});

test('an empty app name header is stored as none', () => {
    expect(
        service.extractClientSdkUsage(
            request({ 'unleash-appname': '' }),
            productionToken,
            now,
        ),
    ).toMatchObject({ appName: 'none' });
});

test.each([
    ['that is blank', ' '],
    ['that is too long', 'a'.repeat(256)],
    ['with a NUL byte', 'check\0out'],
])('an app name, SDK name or SDK version %s is stored as invalid', (_, value) => {
    expect(
        service.extractClientSdkUsage(
            request({
                'unleash-appname': value,
                'unleash-sdk': `${value}:${value}`,
            }),
            productionToken,
            now,
        ),
    ).toMatchObject({
        appName: 'invalid',
        sdkName: 'invalid',
        sdkVersion: 'invalid',
    });
});

test('a token for all projects is stored as {*}', () => {
    expect(
        service.extractClientSdkUsage(
            request({}),
            token('production', ['*']),
            now,
        ),
    ).toMatchObject({ environment: 'production', tokenProjects: ['*'] });
});

const appNameRequest = (appName: string, user?: unknown) =>
    authRequest({ ...sdkHeaders, 'unleash-appname': appName }, user);

test('nothing is written before flush', async () => {
    const { store, service } = setup();
    service.record(appNameRequest('checkout'), now);

    expect(await store.getAll()).toEqual([]);
});

test('flush writes one row per key with the latest time', async () => {
    const { store, service } = setup();
    service.record(appNameRequest('checkout'), subDays(now, 1));
    service.record(appNameRequest('checkout'), now);
    service.record(appNameRequest('payments'), now);
    await service.flush();

    const rows = await store.getAll();
    expect(rows.map((row) => row.appName).sort()).toEqual([
        'checkout',
        'payments',
    ]);
    expect(rows.every((row) => row.lastSeen === now)).toBe(true);
});

test('flush empties the buffer', async () => {
    const { store, service } = setup();
    service.record(appNameRequest('checkout'), now);
    await service.flush();

    const upsert = vi.spyOn(store, 'upsert');
    await service.flush();
    expect(upsert).not.toHaveBeenCalled();
});

test("Edge's own fetches are not recorded", async () => {
    const { store, service } = setup();
    service.record(
        authRequest({ ...sdkHeaders, 'user-agent': 'unleash-edge-20.9.0' }),
        now,
    );
    await service.flush();

    expect(await store.getAll()).toEqual([]);
});

test.each([
    ['a token for all environments', token('*', ['*'])],
    ['a user that is not an API token', { id: 1 }],
    ['no user', null],
])('requests with %s are not recorded', async (_, user) => {
    const { store, service } = setup();
    service.record(authRequest(sdkHeaders, user), now);
    await service.flush();

    expect(await store.getAll()).toEqual([]);
});

test('a full buffer drops new keys but still updates the ones it holds', async () => {
    const { store, service } = setup();
    const sdkVersionRequest = (sdkVersion: string) =>
        authRequest({
            ...sdkHeaders,
            'unleash-sdk': `unleash-node-sdk:${sdkVersion}`,
        });
    for (let index = 0; index < 1000; index++) {
        service.record(sdkVersionRequest(`1.0.${index}`), subDays(now, 1));
    }
    service.record(sdkVersionRequest('one-too-many'), now);
    service.record(sdkVersionRequest('1.0.0'), now);
    await service.flush();

    const rows = await store.getAll();
    expect(rows).toHaveLength(1000);
    expect(
        rows.find((row) => row.sdkVersion === 'one-too-many'),
    ).toBeUndefined();
    expect(rows.find((row) => row.sdkVersion === '1.0.0')?.lastSeen).toEqual(
        now,
    );
});

test('header app names past the cap for a scope are stored as other', async () => {
    const { store, service } = setup();
    for (let index = 0; index < 100; index++) {
        service.record(appNameRequest(`app-${index}`), now);
    }
    await service.flush();

    service.record(appNameRequest('app-0'), now);
    service.record(appNameRequest('app-100'), now);
    service.record(appNameRequest('app-101'), now);
    await service.flush();

    const appNames = (await store.getAll()).map((row) => row.appName);
    expect(appNames).toHaveLength(101);
    expect(appNames).toContain('other');
    expect(appNames).not.toContain('app-100');
    expect(appNames).not.toContain('app-101');
});

test('app names from application tokens are not capped', async () => {
    const { store, service } = setup();
    for (let index = 0; index < 100; index++) {
        service.record(appNameRequest(`app-${index}`), now);
    }
    await service.flush();

    service.record(
        appNameRequest('ignored', token('production', ['b', 'a'], 'payments')),
        now,
    );
    await service.flush();

    expect((await store.getAll()).map((row) => row.appName)).toContain(
        'payments',
    );
});

test('a header request does not undo the exemption of a token app name with the same key', async () => {
    const { store, service } = setup();
    for (let index = 0; index < 100; index++) {
        service.record(appNameRequest(`app-${index}`), now);
    }
    await service.flush();

    service.record(
        appNameRequest('ignored', token('production', ['b', 'a'], 'payments')),
        now,
    );
    service.record(appNameRequest('payments'), now);
    await service.flush();

    const appNames = (await store.getAll()).map((row) => row.appName);
    expect(appNames).toContain('payments');
    expect(appNames).not.toContain('other');
});

const maxAppNamesPerScope = async () =>
    (
        await register
            .getSingleMetric('client_sdk_usage_max_app_names_per_scope')
            ?.get()
    )?.values[0]?.value;

test('a flush reports the most app names stored for one of its scopes, beyond the cap too', async () => {
    const { store, service } = setup();
    await store.upsert(
        Array.from({ length: 105 }, (_, index) => ({
            environment: 'production',
            tokenProjects: ['a', 'b'],
            appName: `app-${index}`,
            sdkName: 'unleash-node-sdk',
            sdkVersion: '6.1.0',
            specVersion: '5.2.0',
            edgeSpecVersion: 'direct',
            lastSeen: now,
        })),
    );
    service.record(appNameRequest('new-app'), now);
    service.record(
        appNameRequest('staging-app', token('staging', ['b', 'a'])),
        now,
    );
    await service.flush();

    expect(await maxAppNamesPerScope()).toBe(105);
});

test('the cap is per scope', async () => {
    const { store, service } = setup();
    for (let index = 0; index < 100; index++) {
        service.record(appNameRequest(`app-${index}`), now);
    }
    service.record(
        appNameRequest('staging-app', token('staging', ['b', 'a'])),
        now,
    );
    await service.flush();

    expect((await store.getAll()).map((row) => row.appName)).toContain(
        'staging-app',
    );
});

test('removeOld deletes rows not seen for 30 days', async () => {
    const { store, service } = setup();
    service.record(appNameRequest('old'), subDays(now, 31));
    service.record(appNameRequest('recent'), subDays(now, 29));
    await service.flush();

    await service.removeOld(now);

    expect((await store.getAll()).map((row) => row.appName)).toEqual([
        'recent',
    ]);
});
