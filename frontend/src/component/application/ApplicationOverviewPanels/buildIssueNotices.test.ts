import { expect, test } from 'vitest';
import { buildIssueNotices } from './buildIssueNotices.ts';

const environment = (
    name: string,
    issues: { missingFeatures?: string[]; outdatedSdks?: string[] } = {},
) => ({
    name,
    instanceCount: 1,
    lastSeen: null,
    sdks: [],
    frontendSdks: [],
    backendSdks: [],
    issues: { missingFeatures: [], outdatedSdks: [], ...issues },
});

test('names each outdated SDK in each environment it runs in', () => {
    const notices = buildIssueNotices(
        {
            environments: [
                environment('development', {
                    outdatedSdks: ['unleash-client-node:5.1.0'],
                }),
                environment('staging', {
                    outdatedSdks: ['unleash-client-node:5.1.0'],
                }),
                environment('production'),
            ],
            issues: { missingStrategies: [] },
        },
        '/instances',
    ).map(({ text }) => text);

    expect(notices).toEqual([
        'Outdated SDK unleash-client-node:5.1.0 runs in Development',
        'Outdated SDK unleash-client-node:5.1.0 runs in Staging',
    ]);
});

test('links an outdated SDK to the instances that run it', () => {
    const [notice] = buildIssueNotices(
        {
            environments: [
                environment('production', { outdatedSdks: ['old-sdk:1.0.0'] }),
            ],
            issues: { missingStrategies: [] },
        },
        '/applications/checkout/instances',
    );

    expect(notice.to).toBe(
        '/applications/checkout/instances?environment=production&query=old-sdk%3A1.0.0',
    );
});

test('counts once the flags and strategy types that do not exist', () => {
    const notices = buildIssueNotices(
        {
            environments: [
                environment('development', {
                    missingFeatures: ['old', 'gone'],
                }),
                environment('production', { missingFeatures: ['gone'] }),
            ],
            issues: { missingStrategies: ['byTenant'] },
        },
        '/instances',
    ).map(({ text }) => text);

    expect(notices).toEqual([
        '2 flags the SDKs ask for do not exist in Unleash: old, gone',
        '1 strategy type the SDKs use does not exist in Unleash: byTenant',
    ]);
});

test('names every missing flag', () => {
    const [notice] = buildIssueNotices(
        {
            environments: [
                environment('production', {
                    missingFeatures: ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
                }),
            ],
            issues: { missingStrategies: [] },
        },
        '/instances',
    ).map(({ text }) => text);

    expect(notice).toBe(
        '7 flags the SDKs ask for do not exist in Unleash: a, b, c, d, e, f, g',
    );
});

test('has nothing to say when the SDKs report no issues', () => {
    const notices = buildIssueNotices(
        {
            environments: [environment('production')],
            issues: { missingStrategies: [] },
        },
        '/instances',
    ).map(({ text }) => text);

    expect(notices).toEqual([]);
});
