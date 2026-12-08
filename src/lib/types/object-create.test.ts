test('untyped Object.create(null) cannot be written to', () => {
    expectTypeOf(Object.create(null)).toEqualTypeOf<Record<string, never>>();
});
