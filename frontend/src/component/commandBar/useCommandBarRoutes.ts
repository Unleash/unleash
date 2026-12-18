import { adminGroups } from 'component/admin/adminRoutes';
import { useRoutes } from 'component/layout/MainLayout/NavigationSidebar/useRoutes';
import type { INavigationMenuItem } from 'interfaces/route';
import { useNewNavigation } from 'hooks/useNewNavigation';
import { useUiFlag } from 'hooks/useUiFlag';
import { appNavigationLinks } from 'component/layout/AppShell/sidebar/appNavigationLinks';
import { useMemo } from 'react';

interface IPageRouteInfo {
    path: string;
    title: string;
    searchText: string;
}

export const useCommandBarRoutes = () => {
    const { routes } = useRoutes();
    const newNavigation = useNewNavigation().navigation === 'new';
    // it leaves the configure menu for the main one, and its route with it
    const applicationsMoved = useUiFlag('applicationOverview');
    const getSearchText = (route: INavigationMenuItem, title: string) => {
        if (route.group && adminGroups[route.group]) {
            return `${title} ${route.path} ${route.group} ${adminGroups[route.group]}`;
        }

        return `${title} ${route.path}`;
    };

    const getRouteTitle = (route: INavigationMenuItem) => {
        if (route.path === '/admin') {
            return 'Admin settings';
        }
        if (newNavigation && route.path === appNavigationLinks.home.to) {
            return appNavigationLinks.home.label;
        }

        return route.title;
    };
    return useMemo(() => {
        const allRoutes: Record<string, IPageRouteInfo> = {};
        for (const route of [
            ...routes.mainNavRoutes,
            ...routes.adminRoutes,
            ...routes.primaryRoutes,
        ]) {
            const title = getRouteTitle(route);
            allRoutes[route.path] = {
                path: route.path,
                title: title,
                searchText: getSearchText(route, title),
            };
        }

        if (applicationsMoved) {
            const { to, label } = appNavigationLinks.applications;
            allRoutes[to] = {
                path: to,
                title: label,
                searchText: `${label} ${to}`,
            };
        }

        return {
            allRoutes,
        };
    }, [routes, newNavigation, applicationsMoved]);
};
