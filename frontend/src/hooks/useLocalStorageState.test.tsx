import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLocalStorageState } from './useLocalStorageState.ts';
import { createLocalStorage } from '../utils/createLocalStorage.ts';
import { toLocalStorageName } from '../utils/localStorageName.ts';
import { render } from 'utils/testRenderer';
import { renderHook, screen, waitFor } from '@testing-library/react';
import { type FC, useState } from 'react';

const TestComponent: FC<{
    keyName: string;
    initialValue: any;
}> = ({ keyName, initialValue }) => {
    const [value, setValue] = useLocalStorageState(keyName, initialValue);

    return (
        <div>
            <span data-testid='storedValue'>{value}</span>
            <button
                type='submit'
                onClick={() => setValue('updatedValue')}
                data-testid='updateButton'
            />
        </div>
    );
};

const AppendingComponent = ({ keyName }: { keyName: string }) => {
    const [items, setItems] = useLocalStorageState<string[]>(keyName, []);

    return (
        <button
            type='button'
            onClick={() => {
                setItems((previous) => [...previous, 'first']);
                setItems((previous) => [...previous, 'second']);
            }}
            data-testid='appendButton'
        >
            {items.join(',')}
        </button>
    );
};

const countWritesTo = (keyName: string) => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');

    return () =>
        setItem.mock.calls.filter(
            ([storageKey]) => storageKey === toLocalStorageName(keyName),
        ).length;
};

const DifferentComponentOnSameKey = ({ keyName }: { keyName: string }) => {
    useLocalStorageState(keyName, 'initialValue');
    const [renders, setRenders] = useState(1);

    return (
        <button
            type='button'
            onClick={() => setRenders((count) => count + 1)}
            data-testid='rerenderButton'
        >
            rendered {renders} times
        </button>
    );
};

describe('useLocalStorageState', () => {
    beforeEach(() => {
        window.localStorage.clear();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('persists the initial value when local storage is empty', () => {
        const writesToTestKey = countWritesTo('testKey');

        render(<TestComponent keyName='testKey' initialValue='initialValue' />);

        expect(screen.getByTestId('storedValue').textContent).toBe(
            'initialValue',
        );
        expect(createLocalStorage('testKey', {}).value).toBe('initialValue');
        expect(writesToTestKey()).toBe(1);
    });

    it('updates the local storage and state when value changes', async () => {
        render(<TestComponent keyName='testKey' initialValue='initialValue' />);
        const writesToTestKey = countWritesTo('testKey');

        screen.getByTestId('updateButton').click();

        expect((await screen.findByTestId('storedValue')).textContent).toBe(
            'updatedValue',
        );
        await waitFor(() => {
            const { value } = createLocalStorage('testKey', {});
            expect(value).toStrictEqual('updatedValue');
        });
        expect(writesToTestKey()).toBe(1);
    });

    it('initializes with the value from local storage if available', async () => {
        createLocalStorage('testKey', {}).setValue('storedValue');

        render(<TestComponent keyName='testKey' initialValue='initialValue' />);

        expect(screen.getByTestId('storedValue').textContent).toBe(
            'storedValue',
        );
    });

    it('keeps a stored value when another component on the same key re-renders for its own reasons', async () => {
        render(
            <>
                <TestComponent keyName='testKey' initialValue='initialValue' />
                <DifferentComponentOnSameKey keyName='testKey' />
            </>,
        );

        screen.getByTestId('updateButton').click();
        await waitFor(() => {
            expect(createLocalStorage('testKey', {}).value).toBe(
                'updatedValue',
            );
        });

        screen.getByTestId('rerenderButton').click();
        await screen.findByText('rendered 2 times');

        expect(createLocalStorage('testKey', {}).value).toBe('updatedValue');
    });

    it('applies each updater function to the latest value', async () => {
        render(<AppendingComponent keyName='testKey' />);
        const writesToTestKey = countWritesTo('testKey');

        screen.getByTestId('appendButton').click();
        await screen.findByText('first,second');

        expect(createLocalStorage('testKey', {}).value).toStrictEqual([
            'first',
            'second',
        ]);
        expect(writesToTestKey()).toBe(2);
    });

    it('keeps the setter stable across re-renders', () => {
        const { result, rerender } = renderHook(() =>
            useLocalStorageState('testKey', 'initialValue'),
        );
        const [, setterFromFirstRender] = result.current;

        rerender();

        const [, setterFromSecondRender] = result.current;
        expect(setterFromSecondRender).toBe(setterFromFirstRender);
    });
});
