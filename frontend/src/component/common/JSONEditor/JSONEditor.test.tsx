import { screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { render } from 'utils/testRenderer';
import JSONEditor from './JSONEditor.tsx';

test('read-only JSON is a labelled read-only textbox, CodeMirror is shown only once the JSON can be edited, and stays mounted when it becomes read-only again', async () => {
    const { rerender } = render(
        <JSONEditor
            aria-label='Payload'
            content={{ json: { a: 1 } }}
            readOnly
        />,
    );

    const readOnlyView = screen.getByRole('textbox', { name: 'Payload' });
    expect(readOnlyView.textContent).toBe('{\n  "a": 1\n}');
    expect(readOnlyView).not.toHaveAttribute('contenteditable');

    rerender(<JSONEditor aria-label='Payload' content={{ json: { a: 1 } }} />);

    const editor = await screen.findByRole('textbox', { name: 'Payload' });
    expect(editor).toHaveAttribute('contenteditable', 'true');

    rerender(
        <JSONEditor
            aria-label='Payload'
            content={{ json: { a: 1 } }}
            readOnly
        />,
    );

    expect(screen.getByRole('textbox', { name: 'Payload' })).toBe(editor);
    expect(editor).toHaveAttribute('contenteditable', 'false');
});
