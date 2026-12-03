import { useState } from 'react';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { render } from 'utils/testRenderer.tsx';
import { expect, test } from 'vitest';
import type { IPayload } from 'interfaces/featureToggle.ts';
import { PayloadValueField } from './PayloadValueField.tsx';

const defaultProps = {
    id: 'variant-payload-value',
    onBlur: () => {},
};

const samplePayloadSchema = {
    type: 'object',
    properties: {
        cta: { type: 'string', title: 'CTA' },
    },
};

const StatefulPayloadValueField = ({
    initialPayload,
    ...props
}: {
    initialPayload: IPayload;
    payloadSchema?: typeof samplePayloadSchema;
}) => {
    const [payload, setPayload] = useState(initialPayload);
    return (
        <PayloadValueField
            {...defaultProps}
            {...props}
            value={payload}
            onChange={setPayload}
        />
    );
};

test('preserves line breaks typed into a string payload', async () => {
    render(
        <StatefulPayloadValueField
            initialPayload={{ type: 'string', value: '' }}
        />,
    );

    await userEvent.type(
        screen.getByRole('textbox', { name: 'Value' }),
        'first line{Enter}second line',
    );

    expect(screen.getByRole('textbox', { name: 'Value' })).toHaveValue(
        'first line\nsecond line',
    );
});

test('shows the form/JSON toggle only when a schema is given and the payload is JSON', () => {
    const { rerender } = render(
        <PayloadValueField
            {...defaultProps}
            payloadSchema={samplePayloadSchema}
            value={{ type: 'json', value: '' }}
            onChange={() => {}}
        />,
    );
    expect(screen.getByRole('button', { name: 'Form' })).toBeInTheDocument();

    rerender(
        <PayloadValueField
            {...defaultProps}
            payloadSchema={samplePayloadSchema}
            value={{ type: 'string', value: '' }}
            onChange={() => {}}
        />,
    );
    expect(
        screen.queryByRole('button', { name: 'Form' }),
    ).not.toBeInTheDocument();

    rerender(
        <PayloadValueField
            {...defaultProps}
            value={{ type: 'json', value: '' }}
            onChange={() => {}}
        />,
    );
    expect(
        screen.queryByRole('button', { name: 'Form' }),
    ).not.toBeInTheDocument();
});

test('defaults to the schema form and preserves the value when toggling to JSON and back', async () => {
    render(
        <StatefulPayloadValueField
            payloadSchema={samplePayloadSchema}
            initialPayload={{ type: 'json', value: '' }}
        />,
    );

    await userEvent.type(screen.getByLabelText('CTA'), 'Start free trial');
    await userEvent.click(screen.getByRole('button', { name: 'JSON' }));

    expect(screen.queryByLabelText('CTA')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Form' }));

    expect(screen.getByLabelText('CTA')).toHaveValue('Start free trial');
});

test('every JSON payload editor is named Value, is described by the field error and announces it', async () => {
    const { rerender } = render(
        <PayloadValueField
            {...defaultProps}
            payloadSchema={samplePayloadSchema}
            value={{ type: 'json', value: '{"cta":"Start"}' }}
            onChange={() => {}}
            error='The payload is too long'
        />,
    );

    expect(
        screen.getByRole('group', { name: 'Value' }),
    ).toHaveAccessibleDescription(/The payload is too long/);

    await userEvent.click(screen.getByRole('button', { name: 'JSON' }));

    expect(
        await screen.findByRole('textbox', { name: 'Value' }),
    ).toHaveAccessibleDescription('The payload is too long');
    expect(screen.getByRole('status')).toHaveTextContent(
        'The payload is too long',
    );

    rerender(
        <PayloadValueField
            {...defaultProps}
            value={{ type: 'json', value: '{"cta":"Start"}' }}
            onChange={() => {}}
            error='The payload is too short'
        />,
    );

    expect(
        await screen.findByRole('textbox', { name: 'Value' }),
    ).toHaveAccessibleDescription('The payload is too short');
    expect(screen.getByRole('status')).toHaveTextContent(
        'The payload is too short',
    );

    rerender(
        <PayloadValueField
            {...defaultProps}
            value={{ type: 'json', value: '{"cta":' }}
            onChange={() => {}}
        />,
    );

    expect(
        await screen.findByRole('textbox', { name: 'Value' }),
    ).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
});

test('invalid JSON disables the form view, and fixing it keeps the JSON view until the user picks the form', () => {
    const { rerender } = render(
        <PayloadValueField
            {...defaultProps}
            payloadSchema={samplePayloadSchema}
            value={{ type: 'json', value: '{not valid' }}
            onChange={() => {}}
        />,
    );

    expect(screen.getByRole('button', { name: 'Form' })).toBeDisabled();

    rerender(
        <PayloadValueField
            {...defaultProps}
            payloadSchema={samplePayloadSchema}
            value={{ type: 'json', value: '{"cta":"Go"}' }}
            onChange={() => {}}
        />,
    );

    expect(screen.getByRole('button', { name: 'Form' })).toBeEnabled();
    expect(screen.queryByLabelText('CTA')).not.toBeInTheDocument();
});

test('shows the raw JSON editor for an existing payload that is valid JSON but not an object', () => {
    render(
        <PayloadValueField
            {...defaultProps}
            payloadSchema={samplePayloadSchema}
            value={{ type: 'json', value: '[1,2,3]' }}
            onChange={() => {}}
        />,
    );

    expect(screen.getByRole('button', { name: 'Form' })).toBeDisabled();
    expect(screen.queryByLabelText('CTA')).not.toBeInTheDocument();
});

test('under a root array schema, only an array payload can be edited as a form', () => {
    const arraySchema = { type: 'array', items: { type: 'string' } };
    const { rerender } = render(
        <PayloadValueField
            {...defaultProps}
            payloadSchema={arraySchema}
            value={{ type: 'json', value: '["eu"]' }}
            onChange={() => {}}
        />,
    );

    expect(screen.getByLabelText('Items 1')).toHaveValue('eu');

    rerender(
        <PayloadValueField
            {...defaultProps}
            payloadSchema={arraySchema}
            value={{ type: 'json', value: '{"cta":"Go"}' }}
            onChange={() => {}}
        />,
    );

    expect(screen.getByRole('button', { name: 'Form' })).toBeDisabled();
});

test('under a nullable root array schema, an array payload is edited as a form', () => {
    render(
        <PayloadValueField
            {...defaultProps}
            payloadSchema={{
                type: ['array', 'null'],
                items: { type: 'string' },
            }}
            value={{ type: 'json', value: '["eu"]' }}
            onChange={() => {}}
        />,
    );

    expect(screen.getByLabelText('Items 1')).toHaveValue('eu');
});

test('shows the raw JSON editor instead of the toggle when no schema is given', () => {
    render(
        <PayloadValueField
            {...defaultProps}
            value={{ type: 'json', value: '{}' }}
            onChange={() => {}}
        />,
    );

    expect(
        screen.queryByRole('button', { name: 'Form' }),
    ).not.toBeInTheDocument();
});

test('offers only the JSON editor when any part of the schema is unsupported by the form', () => {
    render(
        <PayloadValueField
            {...defaultProps}
            payloadSchema={{
                type: 'object',
                properties: {
                    cta: { type: 'string', title: 'CTA' },
                    target: {
                        type: 'array',
                        items: { $ref: '#/$defs/target' },
                    },
                },
            }}
            value={{ type: 'json', value: '{}' }}
            onChange={() => {}}
        />,
    );

    expect(screen.getByRole('button', { name: 'Form' })).toBeDisabled();
    expect(screen.queryByLabelText('CTA')).not.toBeInTheDocument();
});
