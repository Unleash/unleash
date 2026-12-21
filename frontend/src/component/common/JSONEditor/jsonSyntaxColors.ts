export const jsonSyntaxColors = {
    string: '#a11',
    number: '#164',
    null: '#164',
    bool: '#219',
} as const;

export type JSONTokenKind = keyof typeof jsonSyntaxColors;
