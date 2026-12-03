import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { useHiddenScrollContent } from './useHiddenScrollContent.ts';

afterEach(() => {
    vi.unstubAllGlobals();
});

// The global mock in setupTests.ts reports a size only once, when a target is
// first observed, so it cannot report content that grows later.
const stubResizeObserver = () => {
    const observers: { callback: () => void; targets: Set<Element> }[] = [];
    vi.stubGlobal(
        'ResizeObserver',
        class {
            private readonly targets = new Set<Element>();
            constructor(callback: () => void) {
                observers.push({ callback, targets: this.targets });
            }
            observe(target: Element) {
                this.targets.add(target);
            }
            disconnect() {}
        },
    );

    return (target: Element) => {
        for (const { callback, targets } of observers) {
            if (targets.has(target)) {
                callback();
            }
        }
    };
};

const createScroller = ({
    viewport,
    content,
}: {
    viewport: number;
    content: number;
}) => {
    const metrics = { viewport, content, scrollTop: 0 };
    const element = document.createElement('nav');
    const column = element.appendChild(document.createElement('div'));
    Object.defineProperties(element, {
        clientHeight: { get: () => metrics.viewport },
        scrollHeight: {
            get: () => Math.max(metrics.content, metrics.viewport),
        },
        scrollTop: {
            get: () => metrics.scrollTop,
            set: (value: number) => {
                metrics.scrollTop = value;
            },
        },
    });

    const ref = { current: element };
    const render = () => renderHook(() => useHiddenScrollContent(ref));

    const scrollTo = (top: number) =>
        act(() => {
            element.scrollTop = top;
            element.dispatchEvent(new Event('scroll'));
        });

    const setContentHeight = (height: number) => {
        metrics.content = height;
    };

    return { render, scrollTo, setContentHeight, column };
};

test('reports nothing hidden when the content fits', () => {
    const { render } = createScroller({ viewport: 500, content: 300 });

    const { result } = render();

    expect(result.current).toEqual({
        above: false,
        below: false,
    });
});

test('reports content below, and none above, before scrolling', () => {
    const { render } = createScroller({ viewport: 500, content: 900 });

    const { result } = render();

    expect(result.current).toEqual({
        above: false,
        below: true,
    });
});

test('reports content on both sides when scrolled part of the way', () => {
    const scroller = createScroller({ viewport: 500, content: 900 });
    const { result } = scroller.render();

    scroller.scrollTo(200);

    expect(result.current).toEqual({
        above: true,
        below: true,
    });
});

test('reports nothing above when scrolled less than a pixel', () => {
    const scroller = createScroller({ viewport: 500, content: 900 });
    const { result } = scroller.render();

    scroller.scrollTo(0.5);

    expect(result.current).toEqual({
        above: false,
        below: true,
    });
});

test('reports nothing below once scrolled to the very bottom', () => {
    const scroller = createScroller({ viewport: 500, content: 900 });
    const { result } = scroller.render();

    scroller.scrollTo(399.5);

    expect(result.current).toEqual({
        above: true,
        below: false,
    });
});

test('updates when the content grows without scrolling', () => {
    const resize = stubResizeObserver();
    const scroller = createScroller({ viewport: 500, content: 300 });
    const { result } = scroller.render();

    act(() => {
        scroller.setContentHeight(900);
        resize(scroller.column);
    });

    expect(result.current).toEqual({
        above: false,
        below: true,
    });
});
