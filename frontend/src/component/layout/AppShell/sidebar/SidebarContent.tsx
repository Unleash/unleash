import { type FC, useEffect, useRef, useState } from 'react';
import { styled, type Theme } from '@mui/material';
import { Link, useLocation } from 'react-router';
import { ThemeMode } from 'component/common/ThemeMode/ThemeMode';
import UnleashLogo from 'assets/img/logoDarkWithText.svg?react';
import UnleashLogoWhite from 'assets/img/logoWithWhiteText.svg?react';
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined';
import GridViewOutlinedIcon from '@mui/icons-material/GridViewOutlined';
import FlagOutlinedIcon from '@mui/icons-material/FlagOutlined';
import AutoFixNormalIcon from '@mui/icons-material/AutoFixNormal';
import InsightsIcon from '@mui/icons-material/Insights';
import QueryStatsOutlinedIcon from '@mui/icons-material/QueryStatsOutlined';
import { ChangeRequestIcon } from 'component/common/ChangeRequestIcon/ChangeRequestIcon';
import { Badge } from 'component/common/Badge/Badge';
import { useLocalStorageState } from 'hooks/useLocalStorageState';
import { TOP_ROW_HEIGHT } from '../topRowHeight.ts';
import { useHiddenScrollContent } from './useHiddenScrollContent.ts';
import {
    ConfigureWorkspaceNavigation,
    isConfigureWorkspacePage,
} from './ConfigureWorkspaceNavigation.tsx';
import {
    AdminSettingsNavigation,
    isAdminSettingsPage,
} from './AdminSettingsNavigation.tsx';
import { HelpAndResourcesMenu } from './HelpAndResourcesMenu.tsx';
import { appNavigationLinks } from './appNavigationLinks.ts';
import { useVisibleAppNavigationLinks } from './useVisibleAppNavigationLinks.ts';
import { SearchButton } from './SearchButton.tsx';
import { SettingsMenu } from './SettingsMenu.tsx';
import { SidebarCountBadge } from './SidebarCountBadge.tsx';
import { SidebarLink } from './SidebarLink.tsx';
import { useApprovalRequestedCount } from 'hooks/api/getters/useApprovalRequestedCount/useApprovalRequestedCount';
import { SidebarList } from './SidebarList.tsx';
import { SidebarMoreToggle } from './SidebarMoreToggle.tsx';
import { SidebarSection } from './SidebarSection.tsx';
import { sidebarSectionLabels } from './sidebarSectionLabels.ts';
import { MyProjectsSection } from '../projects/MyProjectsSection.tsx';
import { OpenedProjectSection } from '../projects/OpenedProjectSection.tsx';

const StyledNav = styled('nav', {
    shouldForwardProp: (prop) => prop !== 'withHeader',
})<{ withHeader: boolean }>(({ theme, withHeader }) => ({
    height: '100%',
    overflowY: 'auto',
    overscrollBehavior: 'none',
    backgroundColor: theme.palette.appShell.sidebar,
    // Keeps items focused with Tab from scrolling under the sticky logo and
    // footer, so each value must exceed the height of what it clears.
    scrollPaddingTop: withHeader ? TOP_ROW_HEIGHT + 8 : 0,
    scrollPaddingBottom: theme.spacing(10),
}));

const dividerColor = (theme: Theme, shown: boolean) =>
    shown ? theme.palette.divider : 'transparent';

const StyledColumn = styled('div', {
    shouldForwardProp: (prop) => prop !== 'scrollable',
})<{ scrollable: boolean }>(({ theme, scrollable }) => ({
    minHeight: '100%',
    display: 'flex',
    flexDirection: 'column',
    borderRight: `1px solid ${dividerColor(theme, scrollable)}`,
}));

const StyledHeader = styled('div', {
    shouldForwardProp: (prop) => prop !== 'divided',
})<{ divided: boolean }>(({ theme, divided }) => ({
    position: 'sticky',
    top: 0,
    zIndex: 1,
    display: 'flex',
    alignItems: 'center',
    height: TOP_ROW_HEIGHT,
    padding: theme.spacing(0, 1.5),
    backgroundColor: theme.palette.appShell.sidebar,
    borderBottom: `1px solid ${dividerColor(theme, divided)}`,
}));

const StyledPanel = styled('div', {
    shouldForwardProp: (prop) => prop !== 'withHeader',
})<{ withHeader: boolean }>(({ theme, withHeader }) => ({
    flex: 1,
    padding: theme.spacing(1.5),
    paddingTop: withHeader ? 0 : theme.spacing(1.5),
}));

const StyledFooter = styled('div', {
    shouldForwardProp: (prop) => prop !== 'divided',
})<{ divided: boolean }>(({ theme, divided }) => ({
    position: 'sticky',
    bottom: 0,
    zIndex: 1,
    padding: theme.spacing(1, 1.5, 1.5),
    backgroundColor: theme.palette.appShell.sidebar,
    borderTop: `1px solid ${dividerColor(theme, divided)}`,
}));

const StyledLogoLink = styled(Link)(({ theme }) => ({
    display: 'inline-flex',
    padding: theme.spacing(0, 0.5),
    '& svg': { width: 110, height: 'auto' },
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
type ManualChoice = { mode: SidebarMode; pathname: string };

const hasHeader = (mode: SidebarMode) => mode === 'app';

const getPageMode = (pathname: string): SidebarMode => {
    if (isConfigureWorkspacePage(pathname)) return 'workspace';
    if (isAdminSettingsPage(pathname)) return 'admin';
    return 'app';
};

export const SidebarContent: FC<{
    layout: 'drawer' | 'docked';
    searchOpen: boolean;
    onSearch: () => void;
    onSearchDocs?: () => void;
}> = ({ layout, searchOpen, onSearch, onSearchDocs }) => {
    const { pathname } = useLocation();
    // A manual switch lasts until the pathname changes, so sorting or searching
    // a table, which only changes the query string, keeps it. It is cleared
    // rather than ignored so that coming back to the page does not revive it.
    const [choice, setChoice] = useState<ManualChoice | null>(null);
    if (choice && choice.pathname !== pathname) {
        setChoice(null);
    }
    const mode = choice ? choice.mode : getPageMode(pathname);
    const setMode = (next: SidebarMode) => setChoice({ mode: next, pathname });
    const navRef = useRef<HTMLElement>(null);
    const showHeader = hasHeader(mode);
    const contentHidden = useHiddenScrollContent(navRef);

    // Only manual switches move focus, not navigation. This runs after the
    // Settings menu returns focus to its button, so it wins.
    useEffect(() => {
        if (!choice) return;
        navRef.current?.querySelector<HTMLElement>('a[href], button')?.focus();
    }, [choice]);

    return (
        <StyledNav aria-label='Main' ref={navRef} withHeader={showHeader}>
            <StyledColumn
                scrollable={contentHidden.above || contentHidden.below}
            >
                {showHeader ? (
                    <SidebarHeader divided={contentHidden.above} />
                ) : null}
                <SidebarBody
                    mode={mode}
                    searchOpen={searchOpen}
                    onSearch={onSearch}
                    onBack={() => setMode('app')}
                />
                <SidebarFooter
                    divided={contentHidden.below}
                    layout={layout}
                    onSearchDocs={onSearchDocs}
                    onConfigureWorkspace={() => setMode('workspace')}
                    onAdminSettings={() => setMode('admin')}
                />
            </StyledColumn>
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

const WorkspaceSection: FC = () => {
    const visibleLinks = useVisibleAppNavigationLinks();
    const [moreState, setMoreState] = useLocalStorageState<'open' | 'closed'>(
        'app-shell:workspace-more',
        'closed',
    );
    const expanded = moreState === 'open';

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
            {expanded ? (
                <>
                    <SidebarLink
                        {...appNavigationLinks.playground}
                        icon={<AutoFixNormalIcon />}
                    />
                    {visibleLinks.includes(appNavigationLinks.analytics) ? (
                        <SidebarLink
                            {...appNavigationLinks.analytics}
                            icon={<InsightsIcon />}
                        />
                    ) : null}
                    {visibleLinks.includes(appNavigationLinks.impactViews) ? (
                        <SidebarLink
                            {...appNavigationLinks.impactViews}
                            icon={<QueryStatsOutlinedIcon />}
                            badge={
                                <StyledNavBadge color='info'>
                                    Internal
                                </StyledNavBadge>
                            }
                        />
                    ) : null}
                </>
            ) : null}
            <SidebarMoreToggle
                expanded={expanded}
                onToggle={() => setMoreState(expanded ? 'closed' : 'open')}
            />
        </SidebarSection>
    );
};
