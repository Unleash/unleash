import { type FC, useState } from 'react';
import { ButtonBase, styled } from '@mui/material';
import { Link, useLocation } from 'react-router';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { adminGroups, adminRoutes } from 'component/admin/adminRoutes';
import { useAdminRoutes } from 'component/admin/useAdminRoutes';
import { useShowBadge } from 'component/layout/components/EnterprisePlanBadge/useShowBadge';
import type { INavigationMenuItem } from 'interfaces/route';
import { IconRenderer as AdminIconRenderer } from '../../MainLayout/AdminMenu/AdminMenuIcons.tsx';
import { SidebarButton } from './SidebarButton.tsx';
import {
    SidebarPendingAccessRequestsIndicator,
    SidebarCaret,
    SidebarItemIcon,
    sidebarItemStyles,
    SUB_ITEM_INDENT,
} from './SidebarItem.styles.ts';
import { SidebarEnterpriseBadge } from './SidebarEnterpriseBadge.tsx';
import { SidebarList } from './SidebarList.tsx';
import { SidebarSection } from './SidebarSection.tsx';
import { sidebarSectionLabels } from './sidebarSectionLabels.ts';
import { createPageMatcher, findCurrentRoute } from './createPageMatcher.ts';

// Matches every admin path regardless of plan: the filtered list depends on
// ui-config and instance status, so a deep link would show the app navigation
// until they load.
export const isAdminSettingsPage = createPageMatcher(
    adminRoutes.map((route) => route.path),
);

export const adminSettingsHome = adminRoutes[0].path;

type AdminGroup = {
    kind: 'group';
    key: string;
    title: string;
    routes: INavigationMenuItem[];
};
type AdminNavEntry = { kind: 'link'; route: INavigationMenuItem } | AdminGroup;

const groupAdminRoutes = (routes: INavigationMenuItem[]): AdminNavEntry[] => {
    const entries: AdminNavEntry[] = [];
    for (const route of routes) {
        if (!route.group) {
            entries.push({ kind: 'link', route });
            continue;
        }
        const group = entries.find(
            (entry): entry is AdminGroup =>
                entry.kind === 'group' && entry.key === route.group,
        );
        if (group) {
            group.routes.push(route);
        } else {
            entries.push({
                kind: 'group',
                key: route.group,
                title: adminGroups[route.group],
                routes: [route],
            });
        }
    }
    return entries;
};

const StyledLink = styled(Link)(({ theme }) => sidebarItemStyles(theme));

const StyledSubLink = styled(Link)(({ theme }) => ({
    ...sidebarItemStyles(theme),
    paddingLeft: theme.spacing(SUB_ITEM_INDENT),
}));

const StyledGroupToggle = styled(ButtonBase)(({ theme }) => ({
    ...sidebarItemStyles(theme),
    '&[aria-current="location"]': {
        fontWeight: theme.typography.fontWeightBold,
    },
}));

const StyledTrailingCaret = styled(SidebarCaret)({ marginLeft: 'auto' });

const AdminNavGroup: FC<{ group: AdminGroup; currentPath?: string }> = ({
    group,
    currentPath,
}) => {
    const showBadge = useShowBadge();
    const containsCurrent = group.routes.some(
        (route) => route.path === currentPath,
    );
    const [expansion, setExpansion] = useState<'open' | 'closed'>();
    const expanded = expansion ? expansion === 'open' : containsCurrent;

    return (
        <>
            <StyledGroupToggle
                aria-expanded={expanded}
                aria-current={containsCurrent ? 'location' : undefined}
                onClick={() => setExpansion(expanded ? 'closed' : 'open')}
            >
                <SidebarItemIcon>
                    <AdminIconRenderer path={group.key} active={false} />
                </SidebarItemIcon>
                {group.title}
                {!expanded && group.key === 'users' ? (
                    <SidebarPendingAccessRequestsIndicator />
                ) : null}
                <StyledTrailingCaret expanded={expanded} />
            </StyledGroupToggle>
            {expanded ? (
                <SidebarList role='group' aria-label={group.title}>
                    {group.routes.map((route) => (
                        <StyledSubLink
                            key={route.path}
                            to={route.path}
                            aria-current={
                                route.path === currentPath ? 'page' : undefined
                            }
                        >
                            {route.title}
                            {route.path === '/admin/users' ? (
                                <SidebarPendingAccessRequestsIndicator />
                            ) : null}
                            {showBadge(route.menu.mode) ? (
                                <SidebarEnterpriseBadge />
                            ) : null}
                        </StyledSubLink>
                    ))}
                </SidebarList>
            ) : null}
        </>
    );
};

export const AdminSettingsNavigation: FC<{ onBack: () => void }> = ({
    onBack,
}) => {
    const { pathname } = useLocation();
    const routes = useAdminRoutes({ includePlanLocked: true }).filter(
        (route) => route.menu.adminSettings,
    );
    const showBadge = useShowBadge();
    const currentPath = findCurrentRoute(pathname, routes)?.path;

    return (
        <>
            <SidebarButton
                icon={<ArrowBackIcon />}
                label='Back to app'
                onClick={onBack}
            />
            <SidebarSection title={sidebarSectionLabels.adminSettings}>
                {groupAdminRoutes(routes).map((entry) =>
                    entry.kind === 'group' ? (
                        <AdminNavGroup
                            key={entry.key}
                            group={entry}
                            currentPath={currentPath}
                        />
                    ) : (
                        <StyledLink
                            key={entry.route.path}
                            to={entry.route.path}
                            aria-current={
                                entry.route.path === currentPath
                                    ? 'page'
                                    : undefined
                            }
                        >
                            <SidebarItemIcon>
                                <AdminIconRenderer
                                    path={entry.route.path}
                                    active={false}
                                />
                            </SidebarItemIcon>
                            {entry.route.title}
                            {showBadge(entry.route.menu.mode) ? (
                                <SidebarEnterpriseBadge />
                            ) : null}
                        </StyledLink>
                    ),
                )}
            </SidebarSection>
        </>
    );
};
