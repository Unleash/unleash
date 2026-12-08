import { useLayoutEffect, useState } from 'react';

// Only for sticky elements. Once stuck, a sticky element stops moving, so the
// distance stays the same and scrolling causes no re-renders. That is why the
// scroll handler isn't throttled. A non-sticky element would re-render on
// every scroll.
export const useDistanceFromViewportTop = (element: HTMLElement | null) => {
    const [distance, setDistance] = useState(0);

    useLayoutEffect(() => {
        if (!element) return;

        const update = () => setDistance(element.getBoundingClientRect().top);

        // Banners above can move the element without a scroll (by appearing,
        // going away or wrapping onto another line). They always change the
        // body's height when they do, so watch the body's size.
        const observer = new ResizeObserver(update);
        observer.observe(document.body);
        window.addEventListener('scroll', update, { passive: true });
        update();

        return () => {
            observer.disconnect();
            window.removeEventListener('scroll', update);
        };
    }, [element]);

    return distance;
};
