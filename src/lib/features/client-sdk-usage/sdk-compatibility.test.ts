import type { ClientSdkUsage } from './client-sdk-usage-store.js';
import type { FlagCapability } from './flag-capabilities.js';
import { checkSdkCompatibility } from './sdk-compatibility.js';

vi.mock(
    '@unleash/client-specification/capabilities.json',
    async (importOriginal) => {
        const original = await importOriginal<{
            default: { capabilities: object[] };
        }>();
        return {
            default: {
                ...original.default,
                capabilities: [
                    ...original.default.capabilities,
                    { name: 'experimentalOperator', status: 'experimental' },
                ],
            },
        };
    },
);

type Application = Omit<ClientSdkUsage, 'environment' | 'tokenProjects'>;

const application = (overrides: Partial<Application>): Application => ({
    appName: 'checkout',
    sdkName: 'unleash-node-sdk',
    sdkVersion: '6.1.0',
    specVersion: '5.2.0',
    edgeSpecVersion: 'direct',
    lastSeen: new Date('2026-12-10T10:00:00Z'),
    ...overrides,
});

test('an app below a capability is affected, with what it is missing', () => {
    const old = application({ specVersion: '5.2.0' });
    expect(
        checkSdkCompatibility(['cidrOperator', 'regexOperator'], [old]),
    ).toEqual({
        affected: [{ ...old, missing: ['cidrOperator', 'regexOperator'] }],
        unknown: [],
    });
});

test('an app at or above every capability is not listed', () => {
    const exact = application({ appName: 'exact', specVersion: '6.1.0' });
    const newer = application({ appName: 'newer', specVersion: '6.2.1' });
    expect(checkSdkCompatibility(['cidrOperator'], [exact, newer])).toEqual({
        affected: [],
        unknown: [],
    });
});

test('only the capabilities the app is below are missing', () => {
    const app = application({ specVersion: '6.0.0' });
    expect(
        checkSdkCompatibility(['regexOperator', 'cidrOperator'], [app])
            .affected,
    ).toEqual([{ ...app, missing: ['cidrOperator'] }]);
});

test('behind an Edge, the lower of the two spec versions counts', () => {
    const behindOldEdge = application({
        specVersion: '6.2.0',
        edgeSpecVersion: '5.2.0',
    });
    const behindNewEdge = application({
        appName: 'other',
        specVersion: '6.2.0',
        edgeSpecVersion: '6.2.0',
    });
    expect(
        checkSdkCompatibility(['cidrOperator'], [behindOldEdge, behindNewEdge])
            .affected,
    ).toEqual([{ ...behindOldEdge, missing: ['cidrOperator'] }]);
});

test.each([
    'none',
    'invalid',
])('an app with spec version "%s" is unknown', (specVersion) => {
    const app = application({ specVersion });
    expect(checkSdkCompatibility(['cidrOperator'], [app])).toEqual({
        affected: [],
        unknown: [app],
    });
});

test.each([
    'none',
    'invalid',
])('behind an Edge with spec version "%s", the app is unknown, like an SDK that sent none', (edgeSpecVersion) => {
    const app = application({ specVersion: '6.2.0', edgeSpecVersion });
    expect(checkSdkCompatibility(['cidrOperator'], [app])).toEqual({
        affected: [],
        unknown: [app],
    });
});

test('segments never warn, because the server inlines them for old SDKs', () => {
    const old = application({ specVersion: '4.0.0' });
    expect(checkSdkCompatibility(['segments'], [old]).affected).toEqual([]);
});

test('a flag that needs no capability lists no apps, not even ones with an unknown version', () => {
    expect(
        checkSdkCompatibility([], [application({ specVersion: 'none' })]),
    ).toEqual({ affected: [], unknown: [] });
});

test('an experimental capability never warns, as if every SDK had it', () => {
    const old = application({ specVersion: '4.0.0' });
    expect(
        checkSdkCompatibility(
            ['experimentalOperator' as FlagCapability],
            [old],
        ),
    ).toEqual({ affected: [], unknown: [] });
});

test('a flag that only needs experimental capabilities lists no apps, not even ones with an unknown version', () => {
    expect(
        checkSdkCompatibility(
            ['experimentalOperator' as FlagCapability],
            [application({ specVersion: 'none' })],
        ),
    ).toEqual({ affected: [], unknown: [] });
});
