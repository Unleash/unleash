import type { Story, StoryMeta } from 'component/stories/types';
import { ReadOnlyJSON } from './ReadOnlyJSON.tsx';

export const meta: StoryMeta = {
    title: 'Common/JSONEditor/ReadOnlyJSON',
};

const sampleJson = {
    name: 'example',
    enabled: true,
    value: 42,
    tags: ['a', 'b'],
};

export const Default: Story = () => (
    <ReadOnlyJSON content={{ json: sampleJson }} />
);

export const SidePanel: Story = () => (
    <ReadOnlyJSON content={{ json: sampleJson }} editorStyle='sidePanel' />
);
