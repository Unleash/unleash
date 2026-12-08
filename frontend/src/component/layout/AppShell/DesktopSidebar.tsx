import { type FC, type ReactNode, useState } from 'react';
import { styled } from '@mui/material';
import { useStickyHeightAbove } from 'component/common/Sticky/useStickyHeightAbove';
import { useDistanceFromViewportTop } from './useDistanceFromViewportTop.ts';

const SIDEBAR_WIDTH = 240;

const StyledDesktopSidebar = styled('div', {
    shouldForwardProp: (prop) => prop !== 'top',
})<{ top: number }>(({ top }) => ({
    position: 'sticky',
    top,
    width: SIDEBAR_WIDTH,
    flex: 'none',
}));

// Sticky banners stay at the top of the screen, so the sidebar sticks just
// below them. A non-sticky banner pushes the sidebar further down until it
// scrolls away. A sidebar as tall as the screen would then run past the
// bottom and hide its footer, so its height is the screen height minus how
// far down the sidebar starts.
//
// That distance changes as the page scrolls. It is kept in this component so
// that only the sidebar re-renders, and set as an inline style because emotion
// would create a new CSS class for every value.
export const DesktopSidebar: FC<{ children: ReactNode }> = ({ children }) => {
    const [element, setElement] = useState<HTMLElement | null>(null);
    const top = useStickyHeightAbove(element);
    const distanceFromViewportTop = useDistanceFromViewportTop(element);

    return (
        <StyledDesktopSidebar
            ref={setElement}
            top={top}
            style={{ height: `calc(100vh - ${distanceFromViewportTop}px)` }}
        >
            {children}
        </StyledDesktopSidebar>
    );
};
