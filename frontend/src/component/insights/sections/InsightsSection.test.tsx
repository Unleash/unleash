import { screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Sticky } from 'component/common/Sticky/Sticky';
import { render } from 'utils/testRenderer';
import { InsightsSection } from './InsightsSection.tsx';

const HEADER_HEIGHT = 48;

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

test('keeps the section title below the sticky header while scrolling', () => {
    render(
        <>
            <Sticky data-height={HEADER_HEIGHT}>Header</Sticky>
            <InsightsSection title='Flags'>content</InsightsSection>
        </>,
    );

    expect(
        screen.getByRole('heading', { name: 'Flags' }).parentElement,
    ).toHaveStyle({ top: `${HEADER_HEIGHT}px` });
});
