import { type ReactNode, useState } from 'react';
import { expect, test } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import type { StrategyFormState } from 'interfaces/strategy';
import type { StrategyVariantSchema } from 'openapi';
import { compareVariantNames, StrategyVariants } from './StrategyVariants.tsx';
import { weightsAfterHandleDrag } from './variantWeights.ts';
import { strategyVariantsAreValid } from './strategyVariantsValidation.ts';

const server = testServerSetup();

const setupContextApi = () => {
    testServerRoute(server, '/api/admin/context', [{ name: 'appName' }]);
};

const variant = (name: string, weight?: number): StrategyVariantSchema => ({
    name,
    weight: weight ?? 0, // dummy value for variable weights. Will be overwritten by weight distribution.
    weightType: weight === undefined ? 'variable' : 'fix',
    stickiness: 'default',
});

const VariantsEditor = ({
    variants = [],
    variantsNotice,
}: {
    variants?: StrategyVariantSchema[];
    variantsNotice?: ReactNode;
}) => {
    const [strategy, setStrategy] = useState<StrategyFormState>({
        name: 'flexibleRollout',
        variants,
    });

    return (
        <StrategyVariants
            strategy={strategy}
            setStrategy={setStrategy}
            canRenamePreexistingVariants
            variantsNotice={variantsNotice}
        />
    );
};

const pillLabels = () =>
    screen.getAllByRole('tab').map((pill) => pill.textContent);

const fixedWeightsOnBar = () => {
    const handleValueTexts = screen
        .queryAllByRole('slider')
        .map((handle) => handle.getAttribute('aria-valuetext') ?? '');
    const variantValueTexts = handleValueTexts.flatMap((valueText, index) => {
        const [left, right] = valueText.split(', ');
        return index === 0 ? [left, right] : [right];
    });
    return variantValueTexts.flatMap((valueText) => {
        const fixedWeight = valueText.match(/: (\S+%) \(fixed\)$/);
        return fixedWeight ? [fixedWeight[1]] : [];
    });
};

test('adding a variant splits 100% as evenly as the percents allow, with the leftover going to the last variants', async () => {
    setupContextApi();
    render(<VariantsEditor />);

    fireEvent.click(screen.getByTestId('ADD_STRATEGY_VARIANT_BUTTON'));
    fireEvent.click(screen.getByTestId('ADD_STRATEGY_VARIANT_BUTTON'));
    fireEvent.click(screen.getByTestId('ADD_STRATEGY_VARIANT_BUTTON'));

    expect(pillLabels()).toEqual(['33.3%', '33.3%', '33.4%']);
});

test('dragging a handle rounds the dragged weight to a whole percent and trades only within the two variants it separates', async () => {
    setupContextApi();
    render(
        <VariantsEditor
            variants={[
                variant('a', 335),
                variant('b'),
                variant('c'),
                variant('d'),
            ]}
        />,
    );

    const handle = screen.getByRole('slider', {
        name: 'Split between a and b',
    });
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    fireEvent.keyDown(handle, { key: 'ArrowRight' });

    expect(pillLabels()).toEqual(['a36%', 'b19.6%', 'c22.2%', 'd22.2%']);
    expect(fixedWeightsOnBar()).toEqual(['36%', '19.6%']);
    expect(await screen.findByLabelText('Weight')).toHaveValue(36);
});

test('a weight typed in the variant form flows to the pills, redistributing the weight evenly', async () => {
    setupContextApi();
    render(
        <VariantsEditor
            variants={[variant('a'), variant('b'), variant('c')]}
        />,
    );

    fireEvent.change(await screen.findByLabelText('Weight'), {
        target: { value: '50' },
    });

    expect(pillLabels()).toEqual(['a50%', 'b25%', 'c25%']);
    expect(fixedWeightsOnBar()).toEqual(['50%']);
});

test('a typed weight is capped at what the fixed weights of the other variants leave', async () => {
    setupContextApi();
    render(
        <VariantsEditor
            variants={[variant('a', 400), variant('b'), variant('c')]}
        />,
    );

    fireEvent.click(screen.getByRole('tab', { name: /b/ }));
    fireEvent.change(await screen.findByLabelText('Weight'), {
        target: { value: '90' },
    });

    expect(screen.getByLabelText('Weight')).toHaveValue(60);
    expect(pillLabels()).toEqual(['a40%', 'b60%', 'c0%']);
    expect(fixedWeightsOnBar()).toEqual(['40%', '60%']);
});

test('a fixed-weight variant keeps its weight while others are added and retyped', async () => {
    setupContextApi();
    render(<VariantsEditor variants={[variant('a', 400), variant('b')]} />);

    expect(
        await screen.findByLabelText('Weight'),
        "the fixed variant's weight input stays editable",
    ).toBeEnabled();

    fireEvent.click(screen.getByTestId('ADD_STRATEGY_VARIANT_BUTTON'));
    expect(pillLabels()).toEqual(['a40%', 'b30%', '30%']);
    expect(fixedWeightsOnBar()).toEqual(['40%']);

    fireEvent.click(screen.getByRole('tab', { name: /b/ }));
    fireEvent.change(await screen.findByLabelText('Weight'), {
        target: { value: '50' },
    });
    expect(pillLabels()).toEqual(['a40%', 'b50%', '10%']);
    expect(fixedWeightsOnBar()).toEqual(['40%', '50%']);
});

test('a repeated drag event at the same position changes nothing, so a held pointer cannot drain other variants', () => {
    const evenEighths = [125, 125, 125, 125, 125, 125, 125, 125];

    const afterFirstDrag = weightsAfterHandleDrag({
        previousWeights: evenEighths,
        targetPosition: 510,
        draggedHandleIndex: 3,
    });
    expect(afterFirstDrag).toEqual([125, 125, 125, 140, 110, 125, 125, 125]);

    const afterRepeatedEvent = weightsAfterHandleDrag({
        previousWeights: afterFirstDrag,
        targetPosition: 510,
        draggedHandleIndex: 3,
    });
    expect(afterRepeatedEvent).toEqual(afterFirstDrag);
});

test('a drag stops when the shrinking neighbor runs out of weight instead of moving on to the next variant', async () => {
    setupContextApi();
    render(
        <VariantsEditor
            variants={[variant('a'), variant('b'), variant('c'), variant('d')]}
        />,
    );

    const handle = screen.getByRole('slider', {
        name: 'Split between a and b',
    });
    fireEvent.keyDown(handle, { key: 'End' });

    expect(pillLabels()).toEqual(['a50%', 'b0%', 'c25%', 'd25%']);
    expect(fixedWeightsOnBar()).toEqual(['50%', '0%']);

    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(pillLabels()).toEqual(['a50%', 'b0%', 'c25%', 'd25%']);
});

test('dragging fixes the weights of the two variants it separates, always leaving at least one variable variant', async () => {
    setupContextApi();
    render(<VariantsEditor variants={[variant('a'), variant('b')]} />);

    fireEvent.keyDown(
        screen.getByRole('slider', { name: 'Split between a and b' }),
        { key: 'ArrowRight' },
    );

    expect(pillLabels()).toEqual(['a51%', 'b49%']);
    expect(fixedWeightsOnBar()).toEqual(['51%']);
});

test('with the last variant already fixed, only the left side of the pair gets fixed', async () => {
    setupContextApi();
    render(
        <VariantsEditor
            variants={[variant('a'), variant('b'), variant('c', 400)]}
        />,
    );

    fireEvent.keyDown(
        screen.getByRole('slider', { name: 'Split between a and b' }),
        { key: 'ArrowRight' },
    );

    expect(pillLabels()).toEqual(['a31%', 'b29%', 'c40%']);
    expect(fixedWeightsOnBar()).toEqual(['31%', '40%']);
});

test('strategyVariantsAreValid accepts an empty list and rejects duplicate names and wrong weight sums', () => {
    expect(strategyVariantsAreValid([])).toBe(true);
    expect(
        strategyVariantsAreValid([variant('a', 500), variant('a', 500)]),
    ).toBe(false);
    expect(
        strategyVariantsAreValid([variant('a', 500), variant('b', 400)]),
    ).toBe(false);
});

test('a notice passed to the variants is shown with them', async () => {
    setupContextApi();
    render(
        <VariantsEditor
            variants={[variant('blue', 1000)]}
            variantsNotice={<p>Mind the variants</p>}
        />,
    );

    expect(await screen.findByText('Mind the variants')).toBeInTheDocument();
});

describe('variant sorting', () => {
    test('sorts variants alphabetically, empty variants at the end', () => {
        const input = [variant(''), variant('b'), variant(''), variant('a')];
        const sorted = input.toSorted(compareVariantNames);
        expect(sorted).toEqual([
            variant('a'),
            variant('b'),
            variant(''),
            variant(''),
        ]);
    });
    test('empty variants are not reordered on sorting', () => {
        const nameless = (n: number) => variant('', n);
        const input = [
            nameless(1),
            variant('b'),
            nameless(2),
            nameless(3),
            variant('a'),
        ];
        const sorted = input.toSorted(compareVariantNames);
        expect(sorted).toEqual([
            variant('a'),
            variant('b'),
            nameless(1),
            nameless(2),
            nameless(3),
        ]);
    });
});
