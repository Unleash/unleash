import { type RefObject, useEffect, useState } from 'react';

// Scroll positions can be fractional on zoomed or high-DPI screens, so being
// within a pixel of an edge counts as being at it.
const TOLERANCE = 1;

export const useHiddenScrollContent = (ref: RefObject<HTMLElement | null>) => {
    const [above, setAbove] = useState(false);
    const [below, setBelow] = useState(false);

    useEffect(() => {
        const element = ref.current;
        if (!element) return;

        const update = () => {
            const { scrollTop, scrollHeight, clientHeight } = element;
            setAbove(scrollTop > TOLERANCE);
            setBelow(scrollHeight - clientHeight - scrollTop > TOLERANCE);
        };

        // Expanding a section changes the content height without scrolling,
        // so the children are observed too, not only the container.
        const observer = new ResizeObserver(update);
        observer.observe(element);
        for (const child of Array.from(element.children)) {
            observer.observe(child);
        }
        element.addEventListener('scroll', update, { passive: true });
        update();

        return () => {
            observer.disconnect();
            element.removeEventListener('scroll', update);
        };
    }, [ref]);

    return { above, below };
};
