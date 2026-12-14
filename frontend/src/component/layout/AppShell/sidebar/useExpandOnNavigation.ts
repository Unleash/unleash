import { useLayoutEffect } from 'react';
import { useLocation } from 'react-router';

// Layout effect so a page load doesn't paint the current page hidden first - avoid flickering ui.
export const useExpandOnNavigation = (
    hidesCurrentPage: boolean,
    expand: () => void,
) => {
    const { pathname } = useLocation();

    // biome-ignore lint/correctness/useExhaustiveDependencies: runs only on navigation; re-running when the current page gets hidden would undo collapsing over it
    useLayoutEffect(() => {
        if (hidesCurrentPage) {
            expand();
        }
    }, [pathname]);
};
