import type { ButtonProps } from '@mui/material';

export type EditorStyle = 'default' | 'embedded' | 'sidePanel' | 'fill';

export type JSONContent = { text: string } | { json: unknown };

type JSONEditorChange = (text: string) => void;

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
    formatButtonProps?: ButtonProps;
};
