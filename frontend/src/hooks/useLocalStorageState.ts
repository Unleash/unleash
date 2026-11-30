import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createLocalStorage } from '../utils/createLocalStorage.js';

export const useLocalStorageState = <T extends object | string>(
    key: string,
    initialValue: T,
    timeToLive?: number,
) => {
    const initialValueRef = useRef(initialValue);
    const storage = useMemo(
        () => createLocalStorage<T>(key, initialValueRef.current, timeToLive),
        [key, timeToLive],
    );

    const [value, setValue] = useState<T>(storage.value);
    const latestValueRef = useRef(value);

    useEffect(() => {
        storage.setValue(latestValueRef.current);
    }, [storage]);

    const setAndStoreValue = useCallback(
        (update: T | ((previousValue: T) => T)) => {
            const nextValue =
                update instanceof Function
                    ? update(latestValueRef.current)
                    : update;

            latestValueRef.current = nextValue;
            storage.setValue(nextValue);
            setValue(nextValue);
        },
        [storage],
    );

    return [value, setAndStoreValue] as const;
};
