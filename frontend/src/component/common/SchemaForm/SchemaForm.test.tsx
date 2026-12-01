import { useState } from 'react';
import {
    type BoundFunctions,
    fireEvent,
    type queries,
    screen,
    within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { render } from 'utils/testRenderer';
import type { JsonSchemaProperty } from 'interfaces/jsonSchema';
import { SchemaForm } from './SchemaForm.tsx';

const StatefulSchemaForm = ({
    schema,
    initialValue,
    onSave,
}: {
    schema: JsonSchemaProperty;
    initialValue: unknown;
    onSave?: (value: unknown) => void;
}) => {
    const [value, setValue] = useState(initialValue);

    return (
        <SchemaForm
            schema={schema}
            value={value}
            onChange={(next) => {
                setValue(next);
                onSave?.(next);
            }}
        />
    );
};

const field = (
    type: JsonSchemaProperty['type'],
    title: string,
    keywords: JsonSchemaProperty = {},
): JsonSchemaProperty => ({ type, title, ...keywords });

const object = (
    properties: Record<string, JsonSchemaProperty>,
    keywords: JsonSchemaProperty = {},
): JsonSchemaProperty => ({ type: 'object', properties, ...keywords });

const inputValues = (scope: BoundFunctions<typeof queries>, label: string) =>
    scope.getAllByLabelText<HTMLInputElement>(label).map((el) => el.value);

test("each field shows its schema's description and limits", () => {
    render(
        <SchemaForm
            schema={object({
                tier: field('string', 'Tier', {
                    description: 'Billing tier for this account.',
                }),
                enabled: field('boolean', 'Enabled', {
                    description: 'Whether this feature is turned on.',
                }),
                address: field('object', 'Address', {
                    description: 'Where to ship the order.',
                    properties: { city: field('string', 'City') },
                }),
                count: field('integer', 'Count', {
                    minimum: 1,
                    maximum: 128000,
                    multipleOf: 1,
                }),
                handle: field('string', 'Handle', {
                    minLength: 2,
                    maxLength: 50,
                    pattern: '^[a-z]+$',
                    readOnly: true,
                }),
                website: field('string', 'Website', { format: 'uri' }),
                contact: field('string', 'Contact', { format: 'email' }),
                until: field('string', 'Until', { format: 'date-time' }),
            })}
            value={{}}
            onChange={() => {}}
        />,
    );

    expect(screen.getByText('Billing tier for this account.')).toBeVisible();
    expect(screen.getByLabelText('Enabled')).toHaveAccessibleDescription(
        'Whether this feature is turned on.',
    );
    expect(
        within(screen.getByRole('group', { name: 'Address' })).getByText(
            'Where to ship the order.',
        ),
    ).toBeVisible();
    expect(screen.getByLabelText('Count')).toMatchObject({
        type: 'number',
        min: '1',
        max: '128000',
        step: '1',
    });
    const { minLength, maxLength, pattern, disabled } =
        screen.getByLabelText<HTMLInputElement>('Handle');
    expect({ minLength, maxLength, pattern, disabled }).toEqual({
        minLength: 2,
        maxLength: 50,
        pattern: '^[a-z]+$',
        disabled: true,
    });
    expect(screen.getByLabelText('Website')).toHaveAttribute('type', 'url');
    expect(screen.getByLabelText('Contact')).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText('Until')).toHaveAttribute(
        'type',
        'datetime-local',
    );
});

test('each field is stored as its schema declares', async () => {
    let saved: unknown;
    render(
        <StatefulSchemaForm
            schema={object(
                {
                    name: field('string', 'Name'),
                    address: field('object', 'Address', {
                        properties: {
                            city: field('string', 'City'),
                            zip: field('string', 'Zip'),
                        },
                    }),
                    count: field('integer', 'Count'),
                    until: field('string', 'Until', { format: 'date-time' }),
                    enabled: field('boolean', 'Enabled'),
                    size: field('string', 'Size', { enum: ['', 's'] }),
                    region: field(['string', 'null'], 'Region', {
                        enum: ['eu', 'us', null],
                    }),
                    color: field('string', 'Color', { enum: ['red', 'green'] }),
                },
                { required: ['region', 'color'] },
            )}
            initialValue={{
                address: { city: 'Oslo' },
                size: 's',
                region: 'eu',
                color: 'green',
            }}
            onSave={(value) => {
                saved = value;
            }}
        />,
    );

    await userEvent.type(screen.getByLabelText('Name'), 'Ada');
    await userEvent.type(screen.getByLabelText('Zip'), '0150');
    fireEvent.change(screen.getByLabelText('Count'), {
        target: { value: '42' },
    });
    fireEvent.change(screen.getByLabelText('Until'), {
        target: { value: '2026-10-09T04:00' },
    });
    await userEvent.click(screen.getByLabelText('Enabled'));
    await userEvent.click(screen.getByLabelText('Size'));
    await userEvent.click(screen.getByRole('option', { name: 'None' }));
    await userEvent.click(screen.getByLabelText('Region'));
    expect(
        screen.queryByRole('option', { name: 'null' }),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('option', { name: 'None' }));
    await userEvent.click(screen.getByLabelText('Color'));
    expect(
        screen.queryByRole('option', { name: 'None' }),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('option', { name: 'red' }));

    expect(saved).toEqual({
        name: 'Ada',
        address: { city: 'Oslo', zip: '0150' },
        count: 42,
        until: '2026-10-09T04:00:00.000Z',
        enabled: true,
        size: '',
        region: null,
        color: 'red',
    });
    expect(screen.getByLabelText('City')).toHaveValue('Oslo');
    expect(screen.getByLabelText('Until')).toHaveValue('2026-10-09T04:00');
    expect(screen.getByLabelText('Enabled')).toBeChecked();
    expect(screen.getByLabelText('Color')).toHaveTextContent('red');
    await userEvent.click(screen.getByLabelText('Region'));
    expect(screen.getByRole('option', { name: 'None' })).toHaveAttribute(
        'aria-selected',
        'true',
    );
});

test('array and dictionary entries are edited independently, within their size limits', async () => {
    let saved: unknown;
    render(
        <StatefulSchemaForm
            schema={object({
                tags: field('array', 'Tags', {
                    items: { type: 'string' },
                    maxItems: 2,
                }),
                contacts: field('array', 'Contacts', {
                    items: object({
                        name: field('string', 'Name'),
                        labels: field('object', 'Labels', {
                            additionalProperties: { type: 'string' },
                        }),
                    }),
                }),
                offices: field('array', 'Offices', {
                    items: object(
                        { city: field('string', 'City') },
                        { type: ['object', 'null'] },
                    ),
                }),
                branches: field('array', 'Branches', {
                    items: object(
                        { town: field('string', 'Town') },
                        { oneOf: [{ required: ['town'] }] },
                    ),
                }),
                loggers: field('object', 'Loggers', {
                    additionalProperties: { type: 'string' },
                    maxProperties: 1,
                }),
                tagSets: field('object', 'Tag sets', {
                    additionalProperties: {
                        type: 'array',
                        items: { type: 'string' },
                    },
                }),
            })}
            initialValue={{
                tags: ['first'],
                contacts: [
                    { name: 'Alice', labels: { a: '1' } },
                    { name: 'Bob', labels: { b: '2' } },
                    { name: 'Carol', labels: { c: '3' } },
                ],
                offices: [null],
                branches: [{}],
                loggers: { api: 'debug' },
                tagSets: { x: ['p'], y: ['q'], z: ['r'] },
            }}
            onSave={(value) => {
                saved = value;
            }}
        />,
    );

    const tags = within(screen.getByRole('group', { name: 'Tags' }));
    expect(tags.getByLabelText('Tags 1')).toHaveValue('first');
    expect(tags.getByText('1 of 2')).toBeInTheDocument();
    await userEvent.click(tags.getByRole('button', { name: 'Add item' }));
    expect(tags.getByText('2 of 2')).toBeInTheDocument();
    expect(tags.getByRole('button', { name: 'Add item' })).toBeDisabled();
    await userEvent.type(tags.getByLabelText('Tags 2'), 'second');
    await userEvent.click(tags.getByRole('button', { name: 'Remove Tags 1' }));
    expect(tags.getByLabelText('Tags 1')).toHaveValue('second');
    expect(tags.getByRole('button', { name: 'Add item' })).toBeEnabled();

    const contacts = within(screen.getByRole('group', { name: 'Contacts' }));
    await userEvent.click(
        contacts.getByRole('button', { name: 'Remove Contacts 2' }),
    );
    expect(inputValues(contacts, 'Key')).toEqual(['a', 'c']);

    const offices = within(screen.getByRole('group', { name: 'Offices' }));
    expect(
        offices.queryByRole('group', { name: 'Offices 1' }),
    ).not.toBeInTheDocument();
    await userEvent.type(offices.getByLabelText('City'), 'O');
    await userEvent.click(offices.getByRole('button', { name: 'Add item' }));

    const branches = within(screen.getByRole('group', { name: 'Branches' }));
    expect(branches.getByText('Branches 1:')).toBeInTheDocument();
    expect(branches.queryByLabelText('Town')).not.toBeInTheDocument();

    const loggers = within(screen.getByRole('group', { name: 'Loggers' }));
    expect(loggers.getByRole('button', { name: 'Add entry' })).toBeDisabled();
    await userEvent.click(
        loggers.getByRole('button', { name: 'Remove Loggers 1' }),
    );
    expect(loggers.getByText('0 of 1')).toBeInTheDocument();
    await userEvent.click(loggers.getByRole('button', { name: 'Add entry' }));
    await userEvent.type(loggers.getByLabelText('Key'), 'db');
    await userEvent.type(loggers.getByLabelText('Value'), 'info');

    const tagSets = within(screen.getByRole('group', { name: 'Tag sets' }));
    await userEvent.click(
        tagSets.getByRole('button', { name: 'Remove Tag sets 2' }),
    );
    expect(inputValues(tagSets, 'Value 1')).toEqual(['p', 'r']);

    expect(saved).toEqual({
        tags: ['second'],
        contacts: [
            { name: 'Alice', labels: { a: '1' } },
            { name: 'Carol', labels: { c: '3' } },
        ],
        offices: [{ city: 'O' }, {}],
        branches: [{}],
        loggers: { db: 'info' },
        tagSets: { x: ['p'], z: ['r'] },
    });
});

test('a root array or dictionary is edited as a list', async () => {
    let saved: unknown;
    const onChange = (next: unknown) => {
        saved = next;
    };
    const { rerender } = render(
        <SchemaForm
            schema={{ type: 'array', items: { type: 'string' } }}
            value={['eu']}
            onChange={onChange}
        />,
    );

    expect(screen.getByLabelText('Items 1')).toHaveValue('eu');
    await userEvent.click(screen.getByRole('button', { name: 'Add item' }));
    await userEvent.type(screen.getByLabelText('Items 2'), 'u');
    expect(saved).toEqual(['eu', 'u']);

    rerender(
        <SchemaForm
            schema={{
                type: 'object',
                additionalProperties: { type: 'string' },
            }}
            value={{ api: 'debug' }}
            onChange={onChange}
        />,
    );

    expect(screen.getByLabelText('Key')).toHaveValue('api');
    expect(screen.getByLabelText('Value')).toHaveValue('debug');
    await userEvent.click(
        screen.getByRole('button', { name: 'Remove Entries 1' }),
    );
    expect(saved).toEqual({});
});
