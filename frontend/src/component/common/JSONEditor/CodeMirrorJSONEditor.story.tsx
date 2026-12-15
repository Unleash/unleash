import { useState } from 'react';
import type { Story, StoryMeta } from 'component/stories/types';
import { Button } from '@mui/material';
import CodeMirrorJSONEditor from './CodeMirrorJSONEditor.tsx';
import { FormatJSONButton } from './FormatJSONButton.tsx';

export const meta: StoryMeta = {
    title: 'Common/JSONEditor/CodeMirrorJSONEditor',
};

const sampleJson = {
    name: 'example',
    enabled: true,
    value: 42,
    tags: ['a', 'b'],
};

const Controlled = ({ initial }: { initial: string }) => {
    const [text, setText] = useState(initial);
    return (
        <CodeMirrorJSONEditor
            content={{ text }}
            onChange={setText}
            actions={<FormatJSONButton />}
        />
    );
};

export const Default: Story = () => (
    <Controlled initial={JSON.stringify(sampleJson, undefined, 2)} />
);

const ControlledWithStatusBar = () => {
    const [text, setText] = useState(JSON.stringify(sampleJson, undefined, 2));
    return (
        <CodeMirrorJSONEditor content={{ text }} onChange={setText} statusBar />
    );
};

export const WithStatusBar: Story = () => <ControlledWithStatusBar />;

const ControlledWithCustomActions = () => {
    const [text, setText] = useState(JSON.stringify(sampleJson, undefined, 2));
    return (
        <CodeMirrorJSONEditor
            content={{ text }}
            onChange={setText}
            actions={
                <>
                    <Button
                        size='medium'
                        variant='outlined'
                        onClick={() => setText('{}')}
                    >
                        Clear
                    </Button>
                    <FormatJSONButton />
                </>
            }
        />
    );
};

export const WithCustomActions: Story = () => <ControlledWithCustomActions />;

export const ReadOnly: Story = () => (
    <CodeMirrorJSONEditor content={{ json: sampleJson }} readOnly />
);

export const WithValidationError: Story = () => (
    <CodeMirrorJSONEditor
        content={{ text: '{ "key": "value" }' }}
        validationError='Custom validation error: value must be a number'
    />
);

export const InvalidJson: Story = () => (
    <Controlled initial='{ invalid json }' />
);

export const Empty: Story = () => <Controlled initial='' />;
