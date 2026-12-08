import { useContext, useLayoutEffect, useState } from 'react';
import { StickyContext } from './StickyContext.tsx';

export const useStickyHeightAbove = (element: HTMLElement | null) => {
    const context = useContext(StickyContext);
    if (!context) {
        throw new Error(
            'useStickyHeightAbove must be used within a StickyProvider',
        );
    }
    const { getHeightAbove } = context;
    const [height, setHeight] = useState(0);

    useLayoutEffect(() => {
        setHeight(element ? getHeightAbove(element) : 0);
    }, [element, getHeightAbove]);

    return height;
};
