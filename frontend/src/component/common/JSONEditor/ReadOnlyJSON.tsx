import { styled } from '@mui/material';
import type { FC } from 'react';
import { contentToText } from './contentToText.ts';
import { type EditorStyle, editorFrame } from './editorStyle.ts';
import { type JSONTokenKind, jsonSyntaxColors } from './jsonSyntaxColors.ts';
import { jsonTokens } from './jsonTokens.ts';
import type { JSONEditorProps } from './types.ts';

const StyledCode = styled('code', {
    shouldForwardProp: (prop) => prop !== 'editorStyle',
})<{ editorStyle: EditorStyle }>(({ theme, editorStyle }) => ({
    display: 'block',
    padding: theme.spacing(1),
    ...editorFrame(theme, editorStyle),
    fontFamily: 'monospace',
    fontSize: theme.fontSizes.smallBody,
    lineHeight: 1.4,
    whiteSpace: 'pre',
    overflow: 'auto',
    '&::selection, & ::selection': {
        backgroundColor: theme.palette.primary.light,
    },
    ...(editorStyle === 'default' && {
        '&:hover': {
            borderColor: theme.palette.action.disabled,
        },
    }),
}));

const StyledToken = styled('span', {
    shouldForwardProp: (prop) => prop !== 'kind',
})<{ kind: JSONTokenKind }>(({ kind }) => ({
    color: jsonSyntaxColors[kind],
}));

export const ReadOnlyJSON: FC<JSONEditorProps> = ({
    id,
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledBy,
    content,
    editorStyle = 'default',
}) => (
    <StyledCode
        id={id}
        role='textbox'
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-readonly
        aria-multiline
        tabIndex={0}
        editorStyle={editorStyle}
    >
        {jsonTokens(contentToText(content)).map(({ text, kind }, index) =>
            kind ? (
                <StyledToken key={index} kind={kind}>
                    {text}
                </StyledToken>
            ) : (
                text
            ),
        )}
    </StyledCode>
);
