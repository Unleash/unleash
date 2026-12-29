import { vi } from 'vitest';
import {
    featureProjectionsForVersion,
    includeCollaborators,
} from '../feature-projections.js';

const agent = 'python-requests/2.34.2';

test.each([
    ['8.4.0', true],
    ['9.0.0-rc.1', false],
    ['9.0.0', false],
    ['10.0.0', false],
] as const)('uses the %s default and honors explicit overrides', (version, expected) => {
    const definitions = featureProjectionsForVersion(version);
    const flags = { isEnabled: vi.fn().mockReturnValue(false) };
    const include = (value?: string) =>
        includeCollaborators(value, agent, flags, definitions);
    expect(include('collaborators')).toBe(true);
    expect(include('-collaborators')).toBe(false);
    expect(include('invalid')).toBe(expected);
    expect(flags.isEnabled).not.toHaveBeenCalled();
    expect(include()).toBe(expected);
    expect(flags.isEnabled).toHaveBeenCalledTimes(expected ? 1 : 0);
});

test('only the implicit v8 default delegates targeting to the flag', () => {
    const flags = { isEnabled: vi.fn().mockReturnValue(true) };
    const include = (userAgent?: string, value?: string) =>
        includeCollaborators(
            value,
            userAgent,
            flags,
            featureProjectionsForVersion('8.4.0'),
        );
    expect(include(agent)).toBe(false);
    expect(flags.isEnabled).toHaveBeenCalledWith('skipCollaborators', {
        userAgent: agent,
    });
    expect(include(agent, 'collaborators')).toBe(true);
    expect(include(agent, '-collaborators')).toBe(false);
    expect(include(agent, 'unknown')).toBe(true);
    expect(flags.isEnabled).toHaveBeenCalledTimes(1);
    flags.isEnabled.mockReturnValue(false);
    expect(include(agent)).toBe(true);
});
