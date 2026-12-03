import { useRef } from 'react';

export const useRemovableListFocus = <T extends HTMLElement>(
    itemCount: number,
    getEmptyListFocusTarget: () => HTMLElement | null,
) => {
    const itemRefs = useRef<(T | null)[]>([]);

    const nextFocusTarget = (removedIndex: number) => {
        if (removedIndex < itemCount - 1) {
            return itemRefs.current[removedIndex + 1];
        }
        if (removedIndex > 0) {
            return itemRefs.current[removedIndex - 1];
        }
        return getEmptyListFocusTarget();
    };

    return {
        setItemRef: (index: number) => (element: T | null) => {
            itemRefs.current[index] = element;
        },
        focusItem: (index: number) => itemRefs.current[index]?.focus(),
        moveFocusAfterRemoval: (removedIndex: number) =>
            nextFocusTarget(removedIndex)?.focus(),
    };
};
