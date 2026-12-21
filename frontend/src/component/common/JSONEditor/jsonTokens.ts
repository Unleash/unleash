import type { JSONTokenKind } from './jsonSyntaxColors.ts';

export type JSONToken = { text: string; kind?: JSONTokenKind };

const tokenPattern =
    /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false)\b|\b(null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;

const tokenKind = (match: RegExpExecArray): JSONTokenKind | undefined => {
    const [, string, colon, bool, nullValue] = match;
    if (string !== undefined) return colon === undefined ? 'string' : undefined;
    if (bool !== undefined) return 'bool';
    if (nullValue !== undefined) return 'null';
    return 'number';
};

export const jsonTokens = (text: string): JSONToken[] => {
    const tokens: JSONToken[] = [];
    let end = 0;
    for (const match of text.matchAll(tokenPattern)) {
        if (match.index > end) {
            tokens.push({ text: text.slice(end, match.index) });
        }
        tokens.push({ text: match[0], kind: tokenKind(match) });
        end = match.index + match[0].length;
    }
    if (end < text.length) {
        tokens.push({ text: text.slice(end) });
    }
    return tokens;
};
