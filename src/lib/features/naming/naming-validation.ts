import type { IFeatureNaming } from '../../types/model.js';

const compileRegex = (pattern: string) => new RegExp(`^${pattern}$`);

const disallowedStrings = [' ', '\\t', '\\s', '\\n', '\\r', '\\f', '\\v'];

// Helper functions for error messages
const whitespaceError = (pattern: string) =>
    `Names cannot contain whitespace. You've provided a naming pattern that contains a whitespace character: "${pattern}". Remove any whitespace characters from your pattern.`;

const exampleMismatchError = (example: string, pattern: string) =>
    `You've provided a naming example ("${example}") that doesn't match your naming pattern ("${pattern}").`;

const invalidValueError = (valueName: string) =>
    `You've provided a naming ${valueName}, but no naming pattern. You must specify a pattern to use a ${valueName}.`;

export const checkNamingData = (
    naming: IFeatureNaming,
):
    | { state: 'valid' }
    | { state: 'invalid'; reasons: [string, ...string[]] } => {
    const { pattern, example, description } = naming;
    const errors: string[] = [];

    if (disallowedStrings.some((str) => pattern?.includes(str))) {
        errors.push(whitespaceError(pattern as string));
    } else if (pattern && example && !compileRegex(pattern).test(example)) {
        errors.push(exampleMismatchError(example, pattern));
    }

    if (!pattern && example) {
        errors.push(invalidValueError('example'));
    }

    if (!pattern && description) {
        errors.push(invalidValueError('description'));
    }

    const [first, ...rest] = errors;
    if (first) {
        return { state: 'invalid', reasons: [first, ...rest] };
    }

    return { state: 'valid' };
};

export type NameCheckResult =
    | { state: 'valid' }
    | {
          state: 'invalid';
          invalidNames: Set<string>;
      };

export const checkNamesAgainstPattern = (
    featureNames: string[],
    pattern: string | null | undefined,
): NameCheckResult => {
    if (pattern) {
        const regex = compileRegex(pattern);
        const mismatchedNames = featureNames.filter(
            (name) => !regex.test(name),
        );

        if (mismatchedNames.length > 0) {
            return {
                state: 'invalid',
                invalidNames: new Set(mismatchedNames),
            };
        }
    }
    return { state: 'valid' };
};
