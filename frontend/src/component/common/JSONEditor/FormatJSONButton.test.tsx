import { expect, test, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { render } from 'utils/testRenderer';
import CodeMirrorJSONEditor from './CodeMirrorJSONEditor.tsx';
import { FormatJSONButton } from './FormatJSONButton.tsx';

test('Format indents the JSON and is hidden while the editor is read-only', async () => {
    const onChange = vi.fn();
    const { rerender } = render(
        <CodeMirrorJSONEditor
            content={{ text: '{"a":1}' }}
            onChange={onChange}
            actions={<FormatJSONButton />}
        />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Format' }));
    expect(onChange).toHaveBeenCalledWith('{\n  "a": 1\n}');

    rerender(
        <CodeMirrorJSONEditor
            content={{ text: '{"a":1}' }}
            readOnly
            actions={<FormatJSONButton />}
        />,
    );
    expect(screen.queryByRole('button', { name: 'Format' })).toBeNull();
});
