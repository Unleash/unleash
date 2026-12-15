import { type FC, lazy, type ReactNode, Suspense, useState } from 'react';
import { Drawer, styled, useMediaQuery, useTheme } from '@mui/material';
import { useLocation } from 'react-router';
import { SkipNavTarget } from 'component/common/SkipNavLink/SkipNavTarget';
import { EventTimelineProvider } from 'component/events/EventTimeline/EventTimelineProvider';
import { FloatingOnboardingChecklistProvider } from 'component/onboarding/floatingChecklist/FloatingOnboardingChecklistContext.tsx';
import { FloatingOnboardingChecklistVisibilityGate } from 'component/onboarding/floatingChecklist/FloatingOnboardingChecklistVisibilityGate.tsx';
import { HelpButtonHintProvider } from 'component/menu/Header/HelpResources/HelpButtonHintContext.tsx';
import { CommandBarDialog } from 'component/commandBar/CommandBarDialog';
import { searchDocsTracking } from 'component/menu/Header/SearchDocs/searchDocsTracking';
import { useUiFlag } from 'hooks/useUiFlag';
import { AccessRequestsNotifications } from 'component/admin/users/AccessRequestsNotifications/AccessRequestsNotifications';
import { DraftBanner } from 'component/changeRequest/DraftBanner/DraftBanner.tsx';
import { Sticky } from 'component/common/Sticky/Sticky';
import { DesktopSidebar } from './DesktopSidebar.tsx';
import { SidebarContent } from './sidebar/SidebarContent.tsx';
import { PageHeaderRow } from './header/PageHeaderRow.tsx';
import { SwitchBackPopup } from './SwitchBackPopup.tsx';
import { BuildInfo } from './BuildInfo.tsx';
import { CONTENT_MAX_WIDTH } from './appShellStyles.ts';

const LazySearchDocsChat = lazy(() =>
    import('component/menu/Header/SearchDocs/SearchDocs.tsx').then(
        (module) => ({ default: module.SearchDocsChat }),
    ),
);

const DRAWER_WIDTH = 280;

type DrawerState =
    | { status: 'closed' }
    | { status: 'open'; at: string }
    | { status: 'switching'; from: string };

const StyledRoot = styled('div')(({ theme }) => ({
    display: 'flex',
    minHeight: '100vh',
    backgroundColor: theme.palette.appShell.background,
}));

const StyledMainColumn = styled('div')({
    flex: 1,
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
});

const StyledContent = styled('main')(({ theme }) => ({
    flex: 1,
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
    margin: '0 auto',
    padding: theme.spacing(0, 3, 3),
    // Pages use high z-indexes (e.g. theme.zIndex.sticky) for sticky headers.
    // Isolating the <main> element into its own stacking context keeps those
    // z-indexes inside the page content, so modals and drawers rendered at the
    // end of the body still paint above the sticky headers.
    isolation: 'isolate',
    [theme.breakpoints.down('md')]: {
        padding: theme.spacing(0, 2, 3),
    },
}));

// Keeps the navigation button and breadcrumbs in view on small screens, where
// there is no docked sidebar to navigate from. The z-index keeps it above page
// sticky headers, which should offset themselves with useStickyHeightAbove to
// sit below it.
const StyledStickyHeader = styled(Sticky)(({ theme }) => ({
    zIndex: theme.zIndex.sticky + 1,
    backgroundColor: theme.palette.appShell.background,
}));

const StyledAccessRequestsNotifications = styled(AccessRequestsNotifications)(
    ({ theme }) => ({
        top: theme.spacing(2),
    }),
);

export const AppShell: FC<{ children: ReactNode }> = ({ children }) => {
    const theme = useTheme();
    const isSmallScreen = useMediaQuery(theme.breakpoints.down('lg'));
    const searchDocsWidget = useUiFlag('searchDocsWidget');
    const [searchOpen, setSearchOpen] = useState(false);
    const [searchDocsOpen, setSearchDocsOpen] = useState(false);
    // Keyed to the location key, which changes on every navigation (even to
    // the current page), so following any link closes the drawer. Switching
    // sidebar mode navigates too, but carries the drawer over to the new page
    // so the new mode's links can be picked right away.
    const { key: locationKey } = useLocation();
    const [drawer, setDrawer] = useState<DrawerState>({ status: 'closed' });
    if (drawer.status === 'switching' && drawer.from !== locationKey) {
        setDrawer({ status: 'open', at: locationKey });
    }
    const drawerOpen =
        drawer.status === 'switching' ||
        (drawer.status === 'open' && drawer.at === locationKey);

    const sidebar = (
        <SidebarContent
            layout={isSmallScreen ? 'drawer' : 'docked'}
            searchOpen={searchOpen}
            onSearch={() => setSearchOpen(true)}
            onSearchDocs={
                searchDocsWidget ? () => setSearchDocsOpen(true) : undefined
            }
            onSwitchMode={() => {
                if (drawerOpen) {
                    setDrawer({ status: 'switching', from: locationKey });
                }
            }}
        />
    );

    return (
        <HelpButtonHintProvider>
            <FloatingOnboardingChecklistProvider>
                <EventTimelineProvider>
                    <StyledRoot>
                        {isSmallScreen ? (
                            <Drawer
                                open={drawerOpen}
                                onClose={() => setDrawer({ status: 'closed' })}
                                slotProps={{
                                    paper: {
                                        sx: {
                                            width: DRAWER_WIDTH,
                                            // dvh keeps the sidebar footer above
                                            // the browser bars on iOS Safari.
                                            height: '100dvh',
                                        },
                                    },
                                }}
                            >
                                {sidebar}
                            </Drawer>
                        ) : (
                            <DesktopSidebar>{sidebar}</DesktopSidebar>
                        )}
                        <StyledMainColumn>
                            <DraftBanner />
                            <StyledContent>
                                <SkipNavTarget />
                                {isSmallScreen ? (
                                    <StyledStickyHeader>
                                        <PageHeaderRow
                                            onOpenNavigation={() =>
                                                setDrawer({
                                                    status: 'open',
                                                    at: locationKey,
                                                })
                                            }
                                        />
                                    </StyledStickyHeader>
                                ) : (
                                    <PageHeaderRow />
                                )}
                                {children}
                            </StyledContent>
                            <BuildInfo />
                        </StyledMainColumn>
                    </StyledRoot>
                    <FloatingOnboardingChecklistVisibilityGate />
                    <StyledAccessRequestsNotifications />
                    <SwitchBackPopup />
                    <CommandBarDialog
                        open={searchOpen}
                        onOpenChange={setSearchOpen}
                        inputAction='close'
                    />
                    {searchDocsWidget ? (
                        <Suspense fallback={null}>
                            <LazySearchDocsChat
                                open={searchDocsOpen}
                                onOpenChange={setSearchDocsOpen}
                                tracking={searchDocsTracking('help-menu')}
                            />
                        </Suspense>
                    ) : null}
                </EventTimelineProvider>
            </FloatingOnboardingChecklistProvider>
        </HelpButtonHintProvider>
    );
};
