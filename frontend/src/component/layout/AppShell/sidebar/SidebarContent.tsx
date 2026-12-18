import { type FC, type ReactNode, useEffect, useRef, useState } from 'react';
import { styled, type Theme } from '@mui/material';
import { Link, useLocation, useNavigate } from 'react-router';
import { ThemeMode } from 'component/common/ThemeMode/ThemeMode';
import UnleashLogo from 'assets/img/logoDarkWithText.svg?react';
import UnleashLogoWhite from 'assets/img/logoWithWhiteText.svg?react';
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined';
import AppsOutlinedIcon from '@mui/icons-material/AppsOutlined';
import GridViewOutlinedIcon from '@mui/icons-material/GridViewOutlined';
import FlagOutlinedIcon from '@mui/icons-material/FlagOutlined';
import AutoFixNormalIcon from '@mui/icons-material/AutoFixNormal';
import InsightsIcon from '@mui/icons-material/Insights';
import QueryStatsOutlinedIcon from '@mui/icons-material/QueryStatsOutlined';
import { ChangeRequestIcon } from 'component/common/ChangeRequestIcon/ChangeRequestIcon';
import { Badge } from 'component/common/Badge/Badge';
import { useLocalStorageState } from 'hooks/useLocalStorageState';
import { TOP_ROW_HEIGHT } from '../appShellStyles.ts';
import { useHiddenScrollContent } from './useHiddenScrollContent.ts';
import {
    ConfigureWorkspaceNavigation,
    useConfigureWorkspacePages,
} from './ConfigureWorkspaceNavigation.tsx';
import {
    AdminSettingsNavigation,
    adminSettingsHome,
    isAdminSettingsPage,
} from './AdminSettingsNavigation.tsx';
import { HelpAndResourcesMenu } from './HelpAndResourcesMenu.tsx';
import {
    type AppNavigationLink,
    appNavigationLinks,
} from './appNavigationLinks.ts';
import { isWithinPath } from './createPageMatcher.ts';
import { type ExpansionState, isExpanded } from './expansionState.ts';
import { useVisibleAppNavigationLinks } from './useVisibleAppNavigationLinks.ts';
import { SearchButton } from './SearchButton.tsx';
import { SettingsMenu } from './SettingsMenu.tsx';
import { SidebarCountBadge } from './SidebarCountBadge.tsx';
import { SidebarLink } from './SidebarLink.tsx';
import { SIDEBAR_ITEM_PADDING_X } from './SidebarItem.styles.ts';
import { useApprovalRequestedCount } from 'hooks/api/getters/useApprovalRequestedCount/useApprovalRequestedCount';
import { SidebarList } from './SidebarList.tsx';
import { SidebarMoreToggle } from './SidebarMoreToggle.tsx';
import { SidebarSection } from './SidebarSection.tsx';
import { sidebarSectionLabels } from './sidebarSectionLabels.ts';
import { useExpandOnNavigation } from './useExpandOnNavigation.ts';
import { MyProjectsSection } from '../projects/MyProjectsSection.tsx';
import { OpenedProjectSection } from '../projects/OpenedProjectSection.tsx';

const StyledNav = styled('nav')(({ theme }) => ({
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: theme.palette.appShell.sidebar,
    borderRight: `1px solid ${theme.palette.divider}`,
}));

// Only the links scroll, so the scrollbar spans just them and neither the
// header nor the footer covers a link.
const StyledScrollArea = styled('div')(({ theme }) => ({
    flex: 1,
    minHeight: 0,
    overflowY: 'auto',
    overscrollBehavior: 'none',
    // The transparent border insets the thumb from the edges.
    '&::-webkit-scrollbar': { width: 10 },
    '&::-webkit-scrollbar-track': { background: 'transparent' },
    '&::-webkit-scrollbar-thumb': {
        backgroundColor: theme.palette.appShell.scrollbarThumb,
        border: '2px solid transparent',
        backgroundClip: 'padding-box',
        borderRadius: 999,
    },
    '&::-webkit-scrollbar-thumb:hover': {
        backgroundColor: theme.palette.appShell.scrollbarThumbHover,
    },
    // Chrome ignores the ::-webkit-scrollbar styles above on an element that
    // sets scrollbar-width or scrollbar-color, so only browsers without them
    // (Firefox) get these.
    '@supports not selector(::-webkit-scrollbar)': {
        scrollbarWidth: 'thin',
        scrollbarColor: `${theme.palette.appShell.scrollbarThumb} transparent`,
    },
}));

const dividerColor = (theme: Theme, shown: boolean) =>
    shown ? theme.palette.divider : 'transparent';

const StyledHeader = styled('div', {
    shouldForwardProp: (prop) => prop !== 'divided',
})<{ divided: boolean }>(({ theme, divided }) => ({
    flex: 'none',
    display: 'flex',
    alignItems: 'center',
    height: TOP_ROW_HEIGHT,
    padding: theme.spacing(0, 1.5),
    borderBottom: `1px solid ${dividerColor(theme, divided)}`,
}));

const StyledPanel = styled('div', {
    shouldForwardProp: (prop) => prop !== 'withHeader',
})<{ withHeader: boolean }>(({ theme, withHeader }) => ({
    padding: theme.spacing(1.5),
    paddingTop: withHeader ? 0 : theme.spacing(1.5),
}));

const StyledFooter = styled('div', {
    shouldForwardProp: (prop) => prop !== 'divided',
})<{ divided: boolean }>(({ theme, divided }) => ({
    flex: 'none',
    padding: theme.spacing(1, 1.5, 1.5),
    borderTop: `1px solid ${dividerColor(theme, divided)}`,
}));

const StyledLogoLink = styled(Link)(({ theme }) => ({
    display: 'inline-flex',
    padding: theme.spacing(0, SIDEBAR_ITEM_PADDING_X),
    '& svg': { width: 94, height: 'auto' },
}));

const StyledNavBadge = styled(Badge)(({ theme }) => ({
    fontSize: '10px',
    padding: theme.spacing(0, 0.75),
    lineHeight: 1.4,
    whiteSpace: 'nowrap',
}));

const StyledSearchSlot = styled('div')(({ theme }) => ({
    marginBottom: theme.spacing(2),
}));

type SidebarMode = 'app' | 'workspace' | 'admin';

const hasHeader = (mode: SidebarMode) => mode === 'app';

const getPageMode = (
    pathname: string,
    matchesWorkspacePage: (pathname: string) => boolean,
): SidebarMode => {
    if (matchesWorkspacePage(pathname)) return 'workspace';
    if (isAdminSettingsPage(pathname)) return 'admin';
    return 'app';
};

export const SidebarContent: FC<{
    layout: 'drawer' | 'docked';
    searchOpen: boolean;
    onSearch: () => void;
    onSearchDocs?: () => void;
    onSwitchMode: () => void;
}> = ({ layout, searchOpen, onSearch, onSearchDocs, onSwitchMode }) => {
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const { matchesPage, home: configureWorkspaceHome } =
        useConfigureWorkspacePages();
    const mode = getPageMode(pathname, matchesPage);
    const [focusPendingFor, setFocusPendingFor] = useState<SidebarMode | null>(
        null,
    );
    const navRef = useRef<HTMLElement>(null);
    const scrollAreaRef = useRef<HTMLDivElement>(null);
    const showHeader = hasHeader(mode);
    const contentHidden = useHiddenScrollContent(scrollAreaRef);

    const switchMode = (next: SidebarMode, to: string) => {
        onSwitchMode();
        setFocusPendingFor(next);
        navigate(to);
    };

    // Focus moves only on a mode switch, so following a link in the page never
    // pulls focus into the sidebar. It waits for the new mode to render so it
    // lands on that mode's first item, not the old one's. Closing the Settings
    // menu sends focus back to its button; moving focus in an effect, not in the
    // click handler, happens after that, so the menu does not undo it.
    useEffect(() => {
        if (focusPendingFor !== mode) return;
        navRef.current?.querySelector<HTMLElement>('a[href], button')?.focus();
        setFocusPendingFor(null);
    }, [focusPendingFor, mode]);

    return (
        <StyledNav aria-label='Main' ref={navRef}>
            {showHeader ? (
                <SidebarHeader divided={contentHidden.above} />
            ) : null}
            <StyledScrollArea ref={scrollAreaRef}>
                <SidebarBody
                    mode={mode}
                    searchOpen={searchOpen}
                    onSearch={onSearch}
                    onBack={() => switchMode('app', appNavigationLinks.home.to)}
                />
            </StyledScrollArea>
            <SidebarFooter
                divided={contentHidden.below}
                layout={layout}
                onSearchDocs={onSearchDocs}
                onConfigureWorkspace={() =>
                    switchMode('workspace', configureWorkspaceHome)
                }
                onAdminSettings={() => switchMode('admin', adminSettingsHome)}
            />
        </StyledNav>
    );
};

const SidebarBody: FC<{
    mode: SidebarMode;
    searchOpen: boolean;
    onSearch: () => void;
    onBack: () => void;
}> = ({ mode, searchOpen, onSearch, onBack }) => (
    <StyledPanel withHeader={hasHeader(mode)}>
        {mode === 'app' ? (
            <AppNavigation searchOpen={searchOpen} onSearch={onSearch} />
        ) : null}
        {mode === 'workspace' ? (
            <ConfigureWorkspaceNavigation onBack={onBack} />
        ) : null}
        {mode === 'admin' ? <AdminSettingsNavigation onBack={onBack} /> : null}
    </StyledPanel>
);

const SidebarFooter: FC<{
    divided: boolean;
    layout: 'drawer' | 'docked';
    onSearchDocs?: () => void;
    onConfigureWorkspace: () => void;
    onAdminSettings: () => void;
}> = ({
    divided,
    layout,
    onSearchDocs,
    onConfigureWorkspace,
    onAdminSettings,
}) => (
    <StyledFooter divided={divided}>
        <SidebarList>
            <HelpAndResourcesMenu onSearchDocs={onSearchDocs} />
            <SettingsMenu
                layout={layout}
                onConfigureWorkspace={onConfigureWorkspace}
                onAdminSettings={onAdminSettings}
            />
        </SidebarList>
    </StyledFooter>
);

const SidebarHeader: FC<{ divided: boolean }> = ({ divided }) => (
    <StyledHeader divided={divided}>
        <StyledLogoLink to={appNavigationLinks.home.to} aria-label='Unleash'>
            <ThemeMode
                darkmode={<UnleashLogoWhite aria-label='Unleash logo' />}
                lightmode={<UnleashLogo aria-label='Unleash logo' />}
            />
        </StyledLogoLink>
    </StyledHeader>
);

const AppNavigation: FC<{ searchOpen: boolean; onSearch: () => void }> = ({
    searchOpen,
    onSearch,
}) => {
    const visibleLinks = useVisibleAppNavigationLinks();

    return (
        <>
            <StyledSearchSlot>
                <SearchButton expanded={searchOpen} onClick={onSearch} />
            </StyledSearchSlot>
            <SidebarList>
                <SidebarLink
                    {...appNavigationLinks.home}
                    icon={<HomeOutlinedIcon />}
                />
                {visibleLinks.includes(appNavigationLinks.changeRequests) ? (
                    <SidebarLink
                        {...appNavigationLinks.changeRequests}
                        icon={<ChangeRequestIcon />}
                        badge={<ApprovalRequestedBadge />}
                    />
                ) : null}
            </SidebarList>
            <WorkspaceSection />
            <OpenedProjectSection />
            <MyProjectsSection />
        </>
    );
};

// Its own component so the count is only fetched when the link is shown.
const ApprovalRequestedBadge: FC = () => (
    <SidebarCountBadge
        color='primary'
        count={useApprovalRequestedCount().total}
        description='requesting your approval'
    />
);

const workspaceMoreItems: {
    link: AppNavigationLink;
    icon: ReactNode;
    badge?: ReactNode;
}[] = [
    { link: appNavigationLinks.playground, icon: <AutoFixNormalIcon /> },
    { link: appNavigationLinks.analytics, icon: <InsightsIcon /> },
    {
        link: appNavigationLinks.impactViews,
        icon: <QueryStatsOutlinedIcon />,
        badge: <StyledNavBadge color='info'>Internal</StyledNavBadge>,
    },
];

const WorkspaceSection: FC = () => {
    const { pathname } = useLocation();
    const visibleLinks = useVisibleAppNavigationLinks();
    const [moreState, setMoreState] = useLocalStorageState<ExpansionState>(
        'app-shell:workspace-more',
        'follows-current-page',
    );
    // Matched by route, not by visibility: visibility depends on ui-config,
    // which may not have loaded when More is expanded on a page load.
    const currentPageIsUnderMore = workspaceMoreItems.some(({ link }) =>
        isWithinPath(pathname, link.to),
    );

    // Reset to 'follows-current-page' rather than set to 'open' so More
    // collapses again once the page is left.
    useExpandOnNavigation(
        currentPageIsUnderMore && moreState === 'closed',
        () => setMoreState('follows-current-page'),
    );

    const expanded = isExpanded(moreState, currentPageIsUnderMore);

    return (
        <SidebarSection title={sidebarSectionLabels.workspace}>
            <SidebarLink
                {...appNavigationLinks.projects}
                icon={<GridViewOutlinedIcon />}
            />
            <SidebarLink
                {...appNavigationLinks.flagsOverview}
                icon={<FlagOutlinedIcon />}
            />
            {visibleLinks.includes(appNavigationLinks.applications) ? (
                <SidebarLink
                    {...appNavigationLinks.applications}
                    icon={<AppsOutlinedIcon />}
                />
            ) : null}
            {expanded
                ? workspaceMoreItems
                      .filter(({ link }) => visibleLinks.includes(link))
                      .map(({ link, icon, badge }) => (
                          <SidebarLink
                              key={link.to}
                              {...link}
                              icon={icon}
                              badge={badge}
                          />
                      ))
                : null}
            <SidebarMoreToggle
                expanded={expanded}
                onToggle={() => setMoreState(expanded ? 'closed' : 'open')}
            />
        </SidebarSection>
    );
};
