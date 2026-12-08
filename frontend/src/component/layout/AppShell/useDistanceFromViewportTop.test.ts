import { act, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { useDistanceFromViewportTop } from './useDistanceFromViewportTop.ts';

afterEach(() => {
    vi.unstubAllGlobals();
});

// The global mock in setupTests.ts reports a size only once, when a target is
// first observed, so it cannot report the body resizing later.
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

const createElementAt = (top: number) => {
    const position = { top };
    const element = document.createElement('div');
    element.getBoundingClientRect = () => DOMRect.fromRect({ y: position.top });
    return { element, position };
};

test('follows the element while the page scrolls', () => {
    const { element, position } = createElementAt(48);
    const { result } = renderHook(() => useDistanceFromViewportTop(element));

    position.top = 20;
    fireEvent.scroll(window);

    expect(result.current).toBe(20);
});

test('follows the element when a banner above it appears', () => {
    const resize = stubResizeObserver();
    const { element, position } = createElementAt(0);
    const { result } = renderHook(() => useDistanceFromViewportTop(element));

    position.top = 48;
    act(() => resize(document.body));

    expect(result.current).toBe(48);
});
