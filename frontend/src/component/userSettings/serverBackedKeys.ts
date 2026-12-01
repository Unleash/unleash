import { toLocalStorageName } from 'utils/localStorageName';

type ServerBackedKeyDefinition = {
    key: string;
    defaultValue: unknown;
};

export type ServerBackedKey = ServerBackedKeyDefinition & {
    localStorageName: string;
};

const toServerBackedKey = (
    definition: ServerBackedKeyDefinition,
): ServerBackedKey => ({
    ...definition,
    localStorageName: toLocalStorageName(definition.key),
});

export const createServerBackedKeys = (
    definitions: ServerBackedKeyDefinition[],
): ServerBackedKey[] => definitions.map(toServerBackedKey);

export const serverBackedKeys = createServerBackedKeys([]);
