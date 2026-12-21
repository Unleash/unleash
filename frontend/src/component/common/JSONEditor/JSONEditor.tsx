import { styled } from '@mui/material';
import { type FC, lazy, Suspense, useState } from 'react';
import { type EditorStyle, editorHeight } from './editorStyle.ts';
import { ReadOnlyJSON } from './ReadOnlyJSON.tsx';
import type { JSONEditorProps } from './types.ts';

const LazyCodeMirrorJSONEditor = lazy(
    () => import('./CodeMirrorJSONEditor.tsx'),
);

const StyledEditorPlaceholder = styled('div', {
    shouldForwardProp: (prop) => prop !== 'editorStyle',
})<{ editorStyle: EditorStyle }>(({ theme, editorStyle }) => ({
    width: '100%',
    ...editorHeight(theme, editorStyle),
    borderRadius: theme.shape.borderRadiusMedium,
}));

const JSONEditor: FC<JSONEditorProps> = (props) => {
    const [showCodeMirror, setShowCodeMirror] = useState(!props.readOnly);
    if (!props.readOnly && !showCodeMirror) {
        setShowCodeMirror(true);
    }

    if (!showCodeMirror) {
        return <ReadOnlyJSON {...props} />;
    }

    return (
        <Suspense
            fallback={
                <StyledEditorPlaceholder
                    className='skeleton'
                    editorStyle={props.editorStyle ?? 'default'}
                    sx={props.slotProps?.input?.sx}
                />
            }
        >
            <LazyCodeMirrorJSONEditor {...props} />
        </Suspense>
    );
};

export default JSONEditor;
