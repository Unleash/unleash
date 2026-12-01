import { basePath } from './formatPath.js';

const SUFFIX = ':localStorage:v2';

const prefix = () => `${basePath}:`;

export const toLocalStorageName = (key: string): string =>
    `${prefix()}${key}${SUFFIX}`;

export const toLocalStorageKey = (
    localStorageName: string,
): string | undefined => {
    const isNamedByThisApp =
        localStorageName.startsWith(prefix()) &&
        localStorageName.endsWith(SUFFIX) &&
        localStorageName.length > prefix().length + SUFFIX.length;
    return isNamedByThisApp
        ? localStorageName.slice(prefix().length, -SUFFIX.length)
        : undefined;
};
