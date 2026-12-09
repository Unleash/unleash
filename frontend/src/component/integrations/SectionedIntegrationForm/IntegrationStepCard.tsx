import {
    Accordion,
    AccordionDetails,
    AccordionSummary,
    styled,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { type ReactNode, useId } from 'react';
import type { IntegrationSteps } from './useIntegrationSteps.ts';

const StyledAccordion = styled(Accordion)(({ theme }) => ({
    boxShadow: 'none',
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: theme.shape.borderRadiusLarge,
    '&:before': {
        display: 'none',
    },
}));

const StyledAccordionSummary = styled(AccordionSummary)(({ theme }) => ({
    fontWeight: theme.typography.fontWeightBold,
}));

const StyledAccordionDetails = styled(AccordionDetails)(({ theme }) => ({
    borderTop: `1px solid ${theme.palette.divider}`,
    padding: theme.spacing(3, 3.5, 3, 2),
}));

interface IIntegrationStepCardProps {
    stepId: string;
    title: string;
    steps: IntegrationSteps;
    children: ReactNode;
}

export const IntegrationStepCard = ({
    stepId,
    title,
    steps,
    children,
}: IIntegrationStepCardProps) => {
    const headerId = useId();
    const contentId = useId();

    return (
        <StyledAccordion
            square
            expanded={steps.openStepId === stepId}
            onChange={() => steps.toggleStep(stepId)}
            slotProps={{ heading: { component: 'h2' } }}
        >
            <StyledAccordionSummary
                expandIcon={<ExpandMoreIcon />}
                id={headerId}
                aria-controls={contentId}
            >
                {title}
            </StyledAccordionSummary>
            <StyledAccordionDetails>{children}</StyledAccordionDetails>
        </StyledAccordion>
    );
};
