import { render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Sticky } from './Sticky.tsx';
import { StickyProvider } from './StickyProvider.tsx';
import { useStickyHeightAbove } from './useStickyHeightAbove.ts';

const BANNER_HEIGHT = 40;

// jsdom does no layout, so the banner reports a height through a data
// attribute and everything else stays at 0.
beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
        function (this: HTMLElement) {
            return DOMRect.fromRect({
                height: Number(this.dataset.height ?? 0),
            });
        },
    );
});

afterEach(() => {
    vi.restoreAllMocks();
});

const Sidebar = () => {
    const [element, setElement] = useState<HTMLElement | null>(null);
    const heightAbove = useStickyHeightAbove(element);
    return <div ref={setElement}>Height above: {heightAbove}</div>;
};

const Layout = ({ banner }: { banner: boolean }) => (
    <StickyProvider>
        {banner ? <Sticky data-height={BANNER_HEIGHT}>Banner</Sticky> : null}
        <Sidebar />
    </StickyProvider>
);

test('follows a sticky banner that appears above the element', () => {
    const { rerender } = render(<Layout banner={false} />);

    rerender(<Layout banner />);

    expect(screen.getByText(`Height above: ${BANNER_HEIGHT}`)).toBeVisible();
});

test('sums the sticky banners above the element and skips those below it', () => {
    render(
        <StickyProvider>
            <Sticky data-height={40}>First banner</Sticky>
            <Sticky data-height={30}>Second banner</Sticky>
            <Sidebar />
            <Sticky data-height={100}>Page header</Sticky>
        </StickyProvider>,
    );

    expect(screen.getByText('Height above: 70')).toBeVisible();
});

test('drops the height of a sticky banner that goes away', () => {
    const { rerender } = render(<Layout banner />);

    rerender(<Layout banner={false} />);

    expect(screen.getByText('Height above: 0')).toBeVisible();
});
