export type ProjectionDefinitions = Record<
    string,
    {
        default: boolean;
        description: string;
    }
>;

export const parseProjections = <T extends ProjectionDefinitions>(
    value: unknown,
    definitions: T,
) => {
    const overrides = new Map<string, boolean>();
    if (typeof value === 'string') {
        for (const token of value.split(',')) {
            const projection = token.trim();
            const enabled = !projection.startsWith('-');
            const name = enabled ? projection : projection.slice(1);
            if (!Object.hasOwn(definitions, name) || overrides.has(name)) {
                // Treat the entire parameter as absent when any entry is invalid.
                overrides.clear();
                break;
            }
            overrides.set(name, enabled);
        }
    }

    return {
        includes: (name: keyof T & string) =>
            overrides.get(name) ?? definitions[name].default,
    };
};
