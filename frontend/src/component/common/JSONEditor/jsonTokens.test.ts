import { expect, test } from 'vitest';
import { jsonTokens } from './jsonTokens.ts';

const colored = (text: string) =>
    jsonTokens(text)
        .filter(({ kind }) => kind)
        .map(({ text, kind }) => [text, kind]);

test('string, number, boolean and null values each get their own color', () => {
    expect(colored('["a", -1.5e3, true, false, null]')).toEqual([
        ['"a"', 'string'],
        ['-1.5e3', 'number'],
        ['true', 'bool'],
        ['false', 'bool'],
        ['null', 'null'],
    ]);
});

test('keys stay uncolored', () => {
    expect(colored('{ "a" : "b" }')).toEqual([['"b"', 'string']]);
});

test('escaped quotes, digits and keywords inside a string stay part of that string', () => {
    expect(colored('"say \\"true\\" 42"')).toEqual([
        ['"say \\"true\\" 42"', 'string'],
    ]);
});

test('the tokens add up to the original text, even when it is not valid JSON', () => {
    const text = '{ "a": 1, oops: tru }';
    expect(
        jsonTokens(text)
            .map(({ text }) => text)
            .join(''),
    ).toBe(text);
});
