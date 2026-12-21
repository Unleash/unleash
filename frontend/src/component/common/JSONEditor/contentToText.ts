import type { JSONContent } from './types.ts';

export const contentToText = (content: JSONContent): string => {
    if ('text' in content) {
        return content.text;
    }

    return JSON.stringify(content.json, undefined, 2) ?? '';
};
