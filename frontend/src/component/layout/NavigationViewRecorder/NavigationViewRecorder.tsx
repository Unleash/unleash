import { matchPath, useLocation } from 'react-router';
import { routes } from 'component/menu/routes';
import { useNewNavigation } from 'hooks/useNewNavigation';
import { useTracking } from 'hooks/useTracking';
import { useTrackNavigationShown } from '../useTrackNavigationShown.ts';
import { viewNavigationTracking } from '../navigationTracking.ts';

const useIsStandalonePage = () => {
    const { pathname } = useLocation();
    return routes.some(
        ({ path, isStandalone }) => isStandalone && matchPath(path, pathname),
    );
};

export const NavigationViewRecorder = () => {
    const { navigation } = useNewNavigation();
    const trackView = useTracking(viewNavigationTracking);
    const isStandalonePage = useIsStandalonePage();

    const shownNavigation =
        isStandalonePage || navigation === 'unavailable'
            ? undefined
            : navigation;

    useTrackNavigationShown(shownNavigation, (navigation) =>
        trackView('succeeded', { navigation }),
    );

    return null;
};
