import type { Theme } from '@mui/material';

export type EditorStyle = 'default' | 'embedded' | 'sidePanel' | 'fill';

export const editorHeight = (theme: Theme, editorStyle: EditorStyle) =>
    editorStyle === 'sidePanel' || editorStyle === 'fill'
        ? { height: '100%' }
        : { minHeight: theme.spacing(8) };

export const editorFrame = (theme: Theme, editorStyle: EditorStyle) =>
    editorStyle === 'sidePanel' || editorStyle === 'fill'
        ? {
              ...editorHeight(theme, editorStyle),
              border: 0,
              backgroundColor: 'transparent',
          }
        : {
              ...editorHeight(theme, editorStyle),
              border: `1px solid ${
                  editorStyle === 'embedded'
                      ? 'transparent'
                      : theme.palette.divider
              }`,
              borderRadius: theme.shape.borderRadiusMedium,
              backgroundColor: theme.palette.background.paper,
          };
