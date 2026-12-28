import type { Request } from 'express';
import { createTestConfig } from '../../../test/config/test-config.js';
import { ApiUser } from '../../types/api-user.js';
import { ApiTokenType } from '../../types/model.js';
import { ClientSdkUsageService } from './client-sdk-usage-service.js';

const now = new Date('2026-12-09T10:00:00Z');

const serviceWith = (recordClientSdkUsageAppNameHeader: boolean) =>
    new ClientSdkUsageService(
        createTestConfig({
            experimental: { flags: { recordClientSdkUsageAppNameHeader } },
        }),
    );

const service = serviceWith(true);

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
    const headerOff = serviceWith(false);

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
