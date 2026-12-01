import { useCallback, useRef, useState } from 'react';
import { saveSettings } from 'component/userSettings/userSettingsClient';
import { useUiFlag } from 'hooks/useUiFlag';
import { toLocalStorageName } from 'utils/localStorageName';
import { getLocalStorageItem, setLocalStorageItem } from 'utils/storage';

type Update<T> = T | ((previousValue: T) => T);

const expiresAtAfter = (timeToLive: number | undefined) =>
    timeToLive === undefined
        ? undefined
        : new Date(Date.now() + timeToLive).toISOString();

export const useUserSettingState = <T extends object | string>(
    key: string,
    defaultValue: T,
    timeToLive?: number,
) => {
    const isServerBacked = useUiFlag('userSettings');
    const [value, setValue] = useState<T>(
        () => getLocalStorageItem<T>(toLocalStorageName(key)) ?? defaultValue,
    );
    const latestValueRef = useRef(value);

    const setAndStoreValue = useCallback(
        (update: Update<T>) => {
            const nextValue =
                update instanceof Function
                    ? update(latestValueRef.current)
                    : update;

            latestValueRef.current = nextValue;
            setLocalStorageItem(toLocalStorageName(key), nextValue, timeToLive);
            setValue(nextValue);

            if (isServerBacked) {
                void saveSettings({
                    [key]: {
                        value: nextValue,
                        expiresAt: expiresAtAfter(timeToLive),
                    },
                });
            }
        },
        [key, timeToLive, isServerBacked],
    );

    return [value, setAndStoreValue] as const;
};
