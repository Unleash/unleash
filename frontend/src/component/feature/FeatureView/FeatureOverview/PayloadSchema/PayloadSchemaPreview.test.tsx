import { screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { render } from 'utils/testRenderer';
import { PayloadSchemaPreview } from './PayloadSchemaPreview.tsx';

test("the preview starts from the schema's first example, and starts over when the schema changes", () => {
    const schema = {
        type: 'object',
        examples: [{ name: 'Ada' }],
        properties: {
            name: { type: 'string', title: 'Name' },
        },
    };
    const { rerender } = render(
        <PayloadSchemaPreview
            parseResult={{ state: 'parsed', value: schema }}
        />,
    );
    expect(screen.getByLabelText('Name')).toHaveValue('Ada');

    rerender(
        <PayloadSchemaPreview
            parseResult={{
                state: 'parsed',
                value: { ...schema, examples: [{ name: 'Grace' }] },
            }}
        />,
    );
    expect(screen.getByLabelText('Name')).toHaveValue('Grace');
});

test('a missing preview explains what is wrong with the schema', () => {
    const { rerender } = render(
        <PayloadSchemaPreview parseResult={{ state: 'empty' }} />,
    );
    expect(screen.getByText(/write a json schema/i)).toBeInTheDocument();

    rerender(<PayloadSchemaPreview parseResult={{ state: 'unparsable' }} />);
    expect(screen.getByText(/fix the json syntax errors/i)).toBeInTheDocument();

    rerender(
        <PayloadSchemaPreview
            parseResult={{
                state: 'parsed',
                value: {
                    type: 'object',
                    properties: {
                        name: { type: 'string', title: 'Name' },
                        coordinate: {
                            type: 'array',
                            items: [{ type: 'number' }, { type: 'number' }],
                        },
                    },
                },
            }}
        />,
    );
    expect(
        screen.getByText(/can't be rendered as a form yet/i),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();

    rerender(
        <PayloadSchemaPreview
            parseResult={{
                state: 'parsed',
                value: { type: 'object', properties: { name: null } },
            }}
        />,
    );
    expect(
        screen.getByText(/can't be rendered as a form yet/i),
    ).toBeInTheDocument();
});
