import type { Theme } from '@mui/material';

export type EditorStyle = 'default' | 'embedded' | 'sidePanel' | 'fill';

export const editorHeight = (theme: Theme, editorStyle: EditorStyle) =>
    editorStyle === 'sidePanel' || editorStyle === 'fill'
        ? { height: '100%' }
        : { minHeight: theme.spacing(8) };
