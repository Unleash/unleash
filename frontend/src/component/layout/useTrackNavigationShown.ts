import { useEffect, useEffectEvent } from 'react';
import { useCanRecordNavigation } from './useCanRecordNavigation.ts';

export const useTrackNavigationShown = <Shown extends string>(
    shown: Shown | undefined,
    track: (shown: Shown) => void,
) => {
    const canRecord = useCanRecordNavigation();
    const recordable = canRecord ? shown : undefined;
    const trackShown = useEffectEvent(track);

    useEffect(() => {
        if (recordable !== undefined) {
            trackShown(recordable);
        }
    }, [recordable]);
};
