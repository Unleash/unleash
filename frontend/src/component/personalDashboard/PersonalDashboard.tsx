import { useAuthUser } from 'hooks/api/getters/useAuth/useAuthUser';
import {
    Accordion,
    AccordionDetails,
    AccordionSummary,
    styled,
    Typography,
} from '@mui/material';
import ExpandMore from '@mui/icons-material/ExpandMore';
import { useEventTracker } from 'hooks/useEventTracker';
import { useDashboardTimeline } from './useDashboardTimeline.ts';
import { useTracking } from 'hooks/useTracking';
import { personalDashboardTracking } from './personalDashboardTracking.ts';
import { usePageTitle } from 'hooks/usePageTitle';
import { useEffect } from 'react';
import { EventTimeline } from 'component/events/EventTimeline/EventTimeline';
import { Link } from 'react-router';
import { ProjectCardsPanel } from './ProjectCardsPanel.tsx';
import { RecentFlagsPanel } from './RecentFlagsPanel.tsx';
import { DashboardOnboarding } from './DashboardOnboarding.tsx';

const SectionAccordion = styled(Accordion)(({ theme }) => ({
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: theme.shape.borderRadiusMedium,
    backgroundColor: theme.palette.background.paper,
    boxShadow: 'none',
    '& .expanded': {
        '&:before': {
            opacity: '0 !important',
        },
    },
    overflow: 'hidden',
}));

const StyledAccordionSummary = styled(AccordionSummary)(({ theme }) => ({
    border: 'none',
    padding: theme.spacing(2, 4),
    margin: 0,
    // increase specificity to override the default margin
    '&>.MuiAccordionSummary-content.MuiAccordionSummary-content': {
        margin: '0',
    },
}));

const AccordionContent = styled('div')(({ theme }) => ({
    padding: theme.spacing(2, 4),
}));

const StyledAccordionDetails = styled(AccordionDetails)({
    padding: 0,
});

const MainContent = styled('div')(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(2),
}));

const AccordionSummaryText = styled('div')(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(0.5),
}));

const AccordionSummaryHeader = styled('h3')(({ theme }) => ({
    color: theme.palette.text.primary,
    fontSize: theme.typography.body1.fontSize,
    fontWeight: theme.typography.fontWeightBold,
    margin: 0,
}));

const AccordionSummarySubtitle = styled(Typography)(({ theme }) => ({
    color: theme.palette.text.secondary,
    fontSize: theme.typography.body2.fontSize,
    fontWeight: theme.typography.body2.fontWeight,
}));

const EventTimelinePanel = ({
    expanded,
    onToggle,
}: {
    expanded: boolean;
    onToggle: () => void;
}) => {
    const { trackEvent } = useEventTracker();

    const signalsLink = '/integrations/signals';
    return (
        <SectionAccordion
            disableGutters
            expanded={expanded}
            onChange={onToggle}
        >
            <StyledAccordionSummary
                expandIcon={
                    <ExpandMore titleAccess='Toggle timeline section' />
                }
                id='timeline-panel-header'
                aria-controls='timeline-panel-content'
            >
                <AccordionSummaryText>
                    <AccordionSummaryHeader>
                        Event timeline
                    </AccordionSummaryHeader>
                    <AccordionSummarySubtitle>
                        Overview of recent activities across all projects in
                        Unleash. Make debugging easier and{' '}
                        <Link
                            to={signalsLink}
                            onClick={() => {
                                trackEvent('event-timeline', {
                                    props: {
                                        eventType: 'signals clicked',
                                    },
                                });
                            }}
                        >
                            include external signals
                        </Link>{' '}
                        to get a fuller overview.
                    </AccordionSummarySubtitle>
                </AccordionSummaryText>
            </StyledAccordionSummary>
            <StyledAccordionDetails>
                <AccordionContent>
                    <EventTimeline />
                </AccordionContent>
            </StyledAccordionDetails>
        </SectionAccordion>
    );
};

export const PersonalDashboard = () => {
    const { user } = useAuthUser();
    const { expandTimeline, toggleTimeline } = useDashboardTimeline();
    const trackDashboard = useTracking(personalDashboardTracking);

    const name = user?.name || '';

    usePageTitle(name ? `Dashboard: ${name}` : 'Dashboard');

    useEffect(() => {
        trackDashboard('succeeded', {
            timelineSection: expandTimeline ? 'expanded' : 'collapsed',
        });
    }, []);

    return (
        <MainContent>
            <Typography component='h2' variant='h1'>
                Welcome {name}
            </Typography>

            <DashboardOnboarding>
                <EventTimelinePanel
                    expanded={expandTimeline}
                    onToggle={toggleTimeline}
                />
                <ProjectCardsPanel />
                <RecentFlagsPanel />
            </DashboardOnboarding>
        </MainContent>
    );
};
