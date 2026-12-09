import { parseIntegerParam } from './parse-integer-param.js';

test.each([
    ['10', 10],
    ['1e1', 10],
    ['0x10', 16],
    ['10.0', 10],
    [' 10 ', 10],
    ['10.5', undefined],
    ['abc', undefined],
    ['', undefined],
    ['Infinity', undefined],
    ['1e400', undefined],
])('id %j is parsed like the OpenAPI validator does', (raw, expected) => {
    expect(parseIntegerParam(raw)).toBe(expected);
});
