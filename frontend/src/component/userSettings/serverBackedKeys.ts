export type ServerBackedKey = {
    key: string | RegExp;
    defaultValue: unknown;
};

const toFullMatch = (pattern: RegExp) =>
    new RegExp(`^(?:${pattern.source})$`, pattern.flags);

const matches =
    (key: string) =>
    ({ key: nameOrPattern }: ServerBackedKey) =>
        typeof nameOrPattern === 'string'
            ? nameOrPattern === key
            : toFullMatch(nameOrPattern).test(key);

export const findServerBackedKey = (
    serverBackedKeys: ServerBackedKey[],
    key: string,
): ServerBackedKey | undefined => serverBackedKeys.find(matches(key));

export const isServerBackedKey = (
    serverBackedKeys: ServerBackedKey[],
    key: string,
): boolean => findServerBackedKey(serverBackedKeys, key) !== undefined;

export const serverBackedKeys: ServerBackedKey[] = [];
