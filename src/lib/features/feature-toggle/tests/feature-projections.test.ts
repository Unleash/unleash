import {
    featureProjectionsForVersion,
    includeCollaborators,
} from '../feature-projections.js';

test.each([
    ['8.4.0', true],
    ['9.0.0-rc.1', false],
    ['9.0.0', false],
    ['10.0.0', false],
] as const)('uses the %s default and honors explicit overrides', (version, expected) => {
    const definitions = featureProjectionsForVersion(version);
    const include = (value?: string) =>
        includeCollaborators(value, definitions);
    expect(include('collaborators')).toBe(true);
    expect(include('-collaborators')).toBe(false);
    expect(include('invalid')).toBe(expected);
    expect(include()).toBe(expected);
});
