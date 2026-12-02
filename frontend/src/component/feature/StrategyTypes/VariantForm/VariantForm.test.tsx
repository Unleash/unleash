import type { ComponentProps } from 'react';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { render } from 'utils/testRenderer.tsx';
import { testServerRoute, testServerSetup } from 'utils/testServer.ts';
import { expect, test } from 'vitest';
import { WeightType } from 'constants/variantTypes.ts';
import type { StrategyVariantEdit } from '../strategyVariantEdit.ts';
import useUiConfig from 'hooks/api/getters/useUiConfig/useUiConfig.ts';
import { VariantForm } from './VariantForm.tsx';

const server = testServerSetup();

const enablePayloadSchemas = () =>
    testServerRoute(server, '/api/admin/ui-config', {
        versionInfo: { current: { enterprise: 'version' } },
        flags: { payloadSchemas: true },
    });

const defaultVariant: StrategyVariantEdit = {
    id: 'default',
    name: 'default',
    weight: 1000,
    weightType: WeightType.VARIABLE,
    stickiness: 'default',
    new: true,
    isValid: true,
};

const samplePayloadSchema = {
    type: 'object',
    properties: {
        cta: { type: 'string', title: 'CTA', default: 'Start free trial' },
    },
};

const GatedVariantForm = (props: ComponentProps<typeof VariantForm>) => {
    const { loading } = useUiConfig();
    return loading ? null : <VariantForm {...props} />;
};

test('includes the typed payload value in the variant update', async () => {
    let updatedVariant: StrategyVariantEdit | undefined;
    render(
        <VariantForm
            variant={defaultVariant}
            variants={[defaultVariant]}
            updateVariant={(updated) => {
                updatedVariant = updated;
            }}
            changeWeight={() => {}}
            removeVariant={() => {}}
        />,
    );

    await userEvent.type(
        screen.getByRole('textbox', { name: 'Value' }),
        'hello',
    );

    expect(updatedVariant?.payload).toEqual({
        type: 'string',
        value: 'hello',
    });
});

test("initializes a new variant's JSON payload from the schema's default values", async () => {
    enablePayloadSchemas();
    let updatedVariant: StrategyVariantEdit | undefined;
    render(
        <GatedVariantForm
            variant={defaultVariant}
            variants={[defaultVariant]}
            updateVariant={(updated) => {
                updatedVariant = updated;
            }}
            changeWeight={() => {}}
            removeVariant={() => {}}
            payloadSchema={samplePayloadSchema}
        />,
    );

    await screen.findByLabelText('CTA');
    expect(updatedVariant?.payload).toEqual({
        type: 'json',
        value: JSON.stringify({ cta: 'Start free trial' }, null, 2),
    });
});

test("a new variant starts with no payload when the schema can't be shown as a form", async () => {
    enablePayloadSchemas();
    let updatedVariant: StrategyVariantEdit | undefined;
    render(
        <GatedVariantForm
            variant={defaultVariant}
            variants={[defaultVariant]}
            updateVariant={(updated) => {
                updatedVariant = updated;
            }}
            changeWeight={() => {}}
            removeVariant={() => {}}
            payloadSchema={{
                type: 'object',
                properties: { name: { type: 'string' } },
                required: ['name'],
                oneOf: [{ const: 'Alice' }, { const: 'Bob' }],
            }}
        />,
    );

    await screen.findByRole('button', { name: 'Form' });
    expect(updatedVariant).toMatchObject({ payload: undefined });
});

test("keeps an existing variant's missing payload as a plain string when a payload schema is active", async () => {
    enablePayloadSchemas();
    const variant = { ...defaultVariant, new: false };
    let updatedVariant: StrategyVariantEdit | undefined;
    render(
        <GatedVariantForm
            variant={variant}
            variants={[variant]}
            updateVariant={(updated) => {
                updatedVariant = updated;
            }}
            changeWeight={() => {}}
            removeVariant={() => {}}
            payloadSchema={samplePayloadSchema}
        />,
    );

    const valueInput = await screen.findByRole('textbox', { name: 'Value' });
    expect(screen.queryByLabelText('CTA')).not.toBeInTheDocument();

    await userEvent.type(valueInput, 'hello');

    expect(updatedVariant?.payload).toEqual({
        type: 'string',
        value: 'hello',
    });
});

test('shows a payload schema mismatch in both form and JSON view', async () => {
    enablePayloadSchemas();
    render(
        <GatedVariantForm
            variant={defaultVariant}
            variants={[defaultVariant]}
            updateVariant={() => {}}
            changeWeight={() => {}}
            removeVariant={() => {}}
            payloadSchema={samplePayloadSchema}
            payloadSchemaMismatch='data/cta must be shorter'
        />,
    );
    const mismatch =
        "The payload does not match the flag's payload schema: data/cta must be shorter";

    expect(await screen.findByText(mismatch)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'JSON' }));
    expect(screen.getByText(mismatch)).toBeInTheDocument();
});

test("after a failed submit, shows the JSON parser's own error for an invalid JSON payload", async () => {
    enablePayloadSchemas();
    render(
        <GatedVariantForm
            variant={{
                ...defaultVariant,
                new: false,
                payload: { type: 'json', value: '{cta}' },
            }}
            variants={[defaultVariant]}
            updateVariant={() => {}}
            changeWeight={() => {}}
            removeVariant={() => {}}
            payloadSchema={samplePayloadSchema}
            failedVariantsSubmit={{}}
        />,
    );

    expect(
        await screen.findByText(
            "Expected property name or '}' in JSON at position 1 (line 1 column 2)",
        ),
    ).toBeInTheDocument();
});
