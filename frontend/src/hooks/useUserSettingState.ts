import { useCallback, useRef, useState } from 'react';
import { createUserSetting } from 'utils/createUserSetting';
import { useUiFlag } from 'hooks/useUiFlag';
import { readUserSetting, type StoredSetting } from 'utils/readUserSetting';

type Update<T> = T | ((previousValue: T) => T);

export const useUserSettingState = <T extends object | string>(
    setting: StoredSetting,
    defaultValue: T,
    timeToLive?: number,
) => {
    const isServerBacked = useUiFlag('userSettings');
    const [value, setValue] = useState<T>(
        () => (readUserSetting(setting) as T | undefined) ?? defaultValue,
    );
    const latestValueRef = useRef(value);

    const setAndStoreValue = useCallback(
        (update: Update<T>) => {
            const nextValue = createUserSetting<T>(
                setting,
                latestValueRef.current,
                {
                    isServerBacked,
                    timeToLive,
                },
            ).setValue(update);

            latestValueRef.current = nextValue;
            setValue(nextValue);
        },
        [setting, timeToLive, isServerBacked],
    );

    return [value, setAndStoreValue] as const;
};
