import { type FC, lazy, Suspense } from 'react';
import type { JSONEditorProps } from './types.ts';

const LazyCodeMirrorJSONEditor = lazy(
    () => import('./CodeMirrorJSONEditor.tsx'),
);

const JSONEditor: FC<JSONEditorProps> = (props) => (
    <Suspense fallback={null}>
        <LazyCodeMirrorJSONEditor {...props} />
    </Suspense>
);

export default JSONEditor;
