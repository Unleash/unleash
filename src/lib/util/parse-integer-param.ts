import { Ajv } from 'ajv';

// The OpenAPI validator (@wesleytodd/openapi) coerces path params with Ajv
// (`coerceTypes: true`, `strict: false`), but it runs after the permission
// check. Parsing ids the same way ensures code that runs before validation
// agrees with the route handler on which entity an id like `1e1` or `0x10`
// refers to.
const coerceIntegerParam = new Ajv({
    coerceTypes: true,
    strict: false,
}).compile<{
    value: number;
}>({
    type: 'object',
    properties: { value: { type: 'integer' } },
    required: ['value'],
});

export function parseIntegerParam(value: unknown): number | undefined {
    const holder = { value };
    if (!coerceIntegerParam(holder) || !Number.isSafeInteger(holder.value)) {
        return undefined;
    }
    return holder.value;
}
