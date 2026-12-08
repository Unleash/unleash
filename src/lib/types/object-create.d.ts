// Untyped Object.create(null) rejects writes instead of becoming `any`, so
// callers have to name the dictionary type.
interface ObjectConstructor {
    create<T extends object = Record<string, never>>(o: null): T;
}
