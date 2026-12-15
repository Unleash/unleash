import { createContext, useContext } from 'react';
import type { JSONEditorChange } from './types.ts';

type JSONEditorContextValue = {
    text: string;
    readOnly: boolean;
    onChange?: JSONEditorChange;
};

export const JSONEditorContext = createContext<
    JSONEditorContextValue | undefined
>(undefined);

export const useJSONEditor = () => {
    const context = useContext(JSONEditorContext);
    if (!context) {
        throw new Error('useJSONEditor must be used inside a JSONEditor');
    }
    return context;
};
