import type { SxProps, Theme } from '@mui/material';
import type { ReactNode } from 'react';
import type { EditorStyle } from './editorStyle.ts';

export type JSONContent = { text: string } | { json: unknown };

export type JSONEditorChange = (text: string) => void;

type EditorLabel =
    | { 'aria-label': string; 'aria-labelledby'?: never }
    | { 'aria-labelledby': string; 'aria-label'?: never }
    | { 'aria-label'?: never; 'aria-labelledby'?: never };

export type JSONEditorProps = EditorLabel & {
    id?: string;
    autoFocus?: boolean;
    content: JSONContent;
    onChange?: JSONEditorChange;
    onBlur?: () => void;
    placeholder?: string;
    validationError?: string;
    readOnly?: boolean;
    statusBar?: boolean;
    editorStyle?: EditorStyle;
    actions?: ReactNode;
    slotProps?: {
        input?: { sx?: SxProps<Theme> };
        actions?: { sx?: SxProps<Theme> };
    };
};
