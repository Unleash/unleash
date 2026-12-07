import { renderHook, waitFor } from '@testing-library/react';
import {
    dateOperators,
    IN,
    IN_CIDR,
    isCidrOperator,
    multipleValueOperators,
    NOT_IN,
    numOperators,
    REGEX,
    semVerOperators,
    stringOperators,
} from 'constants/operators';
import type { IConstraint } from 'interfaces/strategy';
import { useEditableConstraint } from './useEditableConstraint.js';
import { describe, expect, test, vi } from 'vitest';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import type { ContextFieldSchema } from 'openapi';
import { NUM_EQ } from '@server/util/constants';

const server = testServerSetup();

const setupApi = (contextField?: ContextFieldSchema) => {
    testServerRoute(server, '/api/admin/context', [contextField]);
};

test('calls onUpdate with new state', async () => {
    const initial: IConstraint = {
        contextName: 'context-field',
        operator: NOT_IN,
        values: ['A', 'B'],
    };

    const onUpdate = vi.fn();

    const { result } = renderHook(() =>
        useEditableConstraint(initial, onUpdate),
    );

    result.current.updateConstraint({
        type: 'set operator',
        payload: IN,
    });

    // gets called by useEffect, so we need to wait for the next render.
    await waitFor(() => {
        expect(onUpdate).toHaveBeenCalledWith(
            expect.objectContaining({
                contextName: 'context-field',
                operator: IN,
                values: [],
            }),
        );
    });
});

describe('validators', () => {
    const stringValueOperators = multipleValueOperators.filter(
        (operator) => !isCidrOperator(operator),
    );

    const checkValidator = (
        validator: (...values: string[]) => [boolean, string],
        expectations: [string | string[], boolean][],
    ) => {
        expect(
            expectations.every(([value, outcome]) =>
                Array.isArray(value)
                    ? validator(...value)[0] === outcome
                    : validator(value)[0] === outcome,
            ),
        ).toBe(true);
    };

    test.each(
        numOperators,
    )('picks the right validator for num operator: %s', (operator) => {
        const initial: IConstraint = {
            contextName: 'context-field',
            operator: operator,
            value: '',
        };

        const { result } = renderHook(() =>
            useEditableConstraint(initial, () => {}),
        );

        checkValidator(result.current.validator, [
            ['5', true],
            ['5.6', true],
            ['5,6', false],
            ['not a number', false],
            ['1.2.6', false],
            ['2025-05-13T07:39:23.053Z', false],
        ]);
    });
    test.each(
        semVerOperators,
    )('picks the right validator for semVer operator: %s', (operator) => {
        const initial: IConstraint = {
            contextName: 'context-field',
            operator: operator,
            value: '',
        };

        const { result } = renderHook(() =>
            useEditableConstraint(initial, () => {}),
        );

        checkValidator(result.current.validator, [
            ['5', false],
            ['5.6', false],
            ['5,6', false],
            ['not a number', false],
            ['1.2.6', true],
            ['2025-05-13T07:39:23.053Z', false],
        ]);
    });
    test.each(
        dateOperators,
    )('picks the right validator for date operator: %s', (operator) => {
        const initial: IConstraint = {
            contextName: 'context-field',
            operator: operator,
            value: '',
        };

        const { result } = renderHook(() =>
            useEditableConstraint(initial, () => {}),
        );

        checkValidator(result.current.validator, [
            ['5', false],
            ['5.6', false],
            ['5,6', false],
            ['not a number', false],
            ['1.2.6', false],
            ['2025-05-13T07:39:23.053Z', true],
        ]);
    });
    test.each(
        stringValueOperators,
    )('picks the right value for multi-value operator: %s', (operator) => {
        const initial: IConstraint = {
            contextName: 'context-field',
            operator: operator,
            values: [],
        };

        const { result } = renderHook(() =>
            useEditableConstraint(initial, () => {}),
        );

        checkValidator(result.current.validator, [
            ['5', true],
            [['hey'], true],
            // @ts-expect-error
            [[5, 6], false],
        ]);
    });

    test.each(
        stringValueOperators,
    )('multi-value operator %s should reject fully duplicate inputs and accept new values', (operator) => {
        const initial: IConstraint = {
            contextName: 'context-field',
            operator: operator,
            values: ['a', 'b'],
        };

        const { result } = renderHook(() =>
            useEditableConstraint(initial, () => {}),
        );

        checkValidator(result.current.validator, [
            ['a', false],
            [['a', 'c'], true],
            [['a', 'b'], false],
        ]);
    });

    test('IN_CIDR only accepts IP addresses or CIDR ranges that are not already added', () => {
        const initial: IConstraint = {
            contextName: 'context-field',
            operator: IN_CIDR,
            values: ['10.0.0.0/8'],
        };

        const { result } = renderHook(() =>
            useEditableConstraint(initial, () => {}),
        );

        checkValidator(result.current.validator, [
            ['192.168.1.1', true],
            ['10.0.0.0/16', true],
            ['not an ip', false],
            ['10.0.0.0/8', false],
        ]);
    });
});

describe('legal values', () => {
    const definition = {
        name: 'context-field',
        legalValues: [{ value: 'A' }, { value: '6' }, { value: '10.0.0.0/8' }],
    };
    setupApi(definition);

    test('provides them if present', async () => {
        const initial: IConstraint = {
            contextName: definition.name,
            operator: IN,
            values: [],
        };

        const { result } = renderHook(() =>
            useEditableConstraint(initial, () => {}),
        );
        await waitFor(() => {
            expect(result.current.legalValueData?.legalValues).toStrictEqual(
                definition.legalValues,
            );
        });
    });

    test('updates context definition when changing context field', async () => {
        const initial: IConstraint = {
            contextName: definition.name,
            operator: IN,
            values: [],
        };

        const { result } = renderHook(() =>
            useEditableConstraint(initial, () => {}),
        );
        await waitFor(() => {
            expect(result.current.legalValueData?.legalValues).toStrictEqual(
                definition.legalValues,
            );
        });

        result.current.updateConstraint({
            type: 'set context field',
            payload: 'field-without-legal-values',
        });

        await waitFor(() => {
            expect(result.current.legalValueData).toBeUndefined();
        });
    });
    test('does not add them if no legal values', () => {
        const initial: IConstraint = {
            contextName: 'field-with-no-legal-values',
            operator: IN,
            values: [],
        };

        const { result } = renderHook(() =>
            useEditableConstraint(initial, () => {}),
        );

        expect(result.current.legalValueData).toBeUndefined();
    });
    test('hands the parent the constraint without its deleted legal values', async () => {
        const initial: IConstraint = {
            contextName: definition.name,
            operator: IN,
            values: ['A', 'B'],
        };
        const onUpdate = vi.fn();

        const { result } = renderHook(() =>
            useEditableConstraint(initial, onUpdate),
        );
        await waitFor(() => {
            expect(
                result.current.legalValueData?.deletedLegalValues,
            ).toStrictEqual(new Set(['B']));
        });
        expect(result.current.selectedValues).toStrictEqual(
            new Set(['A', 'B']),
        );
        expect(onUpdate.mock.lastCall?.[0]).toMatchObject({ values: ['A'] });

        result.current.updateConstraint({
            type: 'add value(s)',
            payload: '6',
        });

        await waitFor(() => {
            expect(result.current.constraint).toMatchObject({
                values: new Set(['A', '6']),
            });
        });
    });
    test('identifies invalid legal values', async () => {
        const initial: IConstraint = {
            contextName: definition.name,
            operator: NUM_EQ,
            values: [],
        };

        const { result } = renderHook(() =>
            useEditableConstraint(initial, () => {}),
        );
        await waitFor(() => {
            expect(
                result.current.legalValueData?.invalidLegalValues,
            ).toStrictEqual(new Set(['A', '10.0.0.0/8']));
        });
    });
    test('identifies invalid legal values for the IN_CIDR operator', async () => {
        const initial: IConstraint = {
            contextName: definition.name,
            operator: IN_CIDR,
            values: [],
        };

        const { result } = renderHook(() =>
            useEditableConstraint(initial, () => {}),
        );
        await waitFor(() => {
            expect(
                result.current.legalValueData?.invalidLegalValues,
            ).toStrictEqual(new Set(['A', '6']));
        });
    });
});

describe('invertedDisabled', () => {
    test('is true when the operator is REGEX', () => {
        const initial: IConstraint = {
            contextName: 'context-field',
            operator: REGEX,
            value: '',
        };
        const { result } = renderHook(() =>
            useEditableConstraint(initial, () => {}),
        );
        expect(result.current.invertedDisabled).toBe(true);
    });

    test.each([
        ...multipleValueOperators,
        ...numOperators,
        ...semVerOperators,
        ...dateOperators,
        ...stringOperators,
    ])('is false for non-REGEX operator %s', (operator) => {
        const initial: IConstraint = {
            contextName: 'context-field',
            operator,
            values: [],
        };
        const { result } = renderHook(() =>
            useEditableConstraint(initial, () => {}),
        );
        expect(result.current.invertedDisabled).toBe(false);
    });
});
