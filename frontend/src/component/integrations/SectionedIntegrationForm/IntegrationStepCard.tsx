import {
    Accordion,
    AccordionDetails,
    AccordionSummary,
    accordionClasses,
    accordionSummaryClasses,
    styled,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import CheckIcon from '@mui/icons-material/Check';
import { type ReactNode, useId, useRef } from 'react';
import { Badge } from 'component/common/Badge/Badge';
import { ScreenReaderOnly } from 'component/common/ScreenReaderOnly/ScreenReaderOnly';
import { Truncator } from 'component/common/Truncator/Truncator';
import { focusFirstInvalidField } from './focusFirstInvalidField.ts';
import type { IntegrationSteps } from './useIntegrationSteps.ts';

const StyledAccordion = styled(Accordion)(({ theme }) => ({
    boxShadow: 'none',
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: theme.shape.borderRadiusLarge,
    '&:before': {
        display: 'none',
    },
    [`&.${accordionClasses.disabled}`]: {
        backgroundColor: theme.palette.background.paper,
    },
}));

const StyledAccordionSummary = styled(AccordionSummary)(({ theme }) => ({
    fontWeight: theme.typography.fontWeightBold,
    [`&.${accordionSummaryClasses.disabled}`]: {
        opacity: 1,
        [`& .${accordionSummaryClasses.expandIconWrapper}`]: {
            opacity: 0.5,
        },
    },
}));

const StyledCompletedBadge = styled(Badge)(({ theme }) => ({
    backgroundColor: theme.palette.success.main,
    color: theme.palette.success.contrastText,
    border: `1px solid ${theme.palette.success.main}`,
}));

const StyledCurrentBadge = styled(Badge)(({ theme }) => ({
    backgroundColor: theme.palette.primary.main,
    color: theme.palette.primary.contrastText,
    border: `1px solid ${theme.palette.primary.main}`,
}));

const StyledTitle = styled('span')({
    flexShrink: 0,
});

const StyledSummary = styled('span')(({ theme }) => ({
    marginLeft: 'auto',
    minWidth: 0,
    fontSize: theme.typography.body2.fontSize,
    fontWeight: theme.typography.fontWeightRegular,
    color: theme.palette.text.secondary,
}));

const StyledAccordionDetails = styled(AccordionDetails)(({ theme }) => ({
    borderTop: `1px solid ${theme.palette.divider}`,
    padding: theme.spacing(3, 3.5, 3, 2),
    '&[data-numbered]': {
        paddingLeft: theme.spacing(6.5),
    },
}));

interface IStepBadgeProps {
    stepNumber: number;
    isCompleted: boolean;
    isOpen: boolean;
}

const StepBadge = ({ stepNumber, isCompleted, isOpen }: IStepBadgeProps) => {
    if (isCompleted) {
        return (
            <StyledCompletedBadge round>
                <CheckIcon fontSize='small' />
            </StyledCompletedBadge>
        );
    }
    if (isOpen) {
        return <StyledCurrentBadge round>{stepNumber}</StyledCurrentBadge>;
    }
    return (
        <Badge color='neutral' round>
            {stepNumber}
        </Badge>
    );
};

interface IIntegrationStepCardProps {
    stepId: string;
    title: string;
    steps: IntegrationSteps;
    summary?: string;
    children: ReactNode;
}

export const IntegrationStepCard = ({
    stepId,
    title,
    steps,
    summary,
    children,
}: IIntegrationStepCardProps) => {
    const header = useRef<HTMLDivElement>(null);
    const headerId = useId();
    const contentId = useId();
    const stepNumber = steps.stepNumber(stepId);
    const isOpen = steps.openStepId === stepId;
    const isCompleted = steps.isStepCompleted(stepId);
    const position = `Step ${stepNumber} of ${steps.stepCount}`;
    const closedSummary = isCompleted && !isOpen ? summary : undefined;

    const focusOpenedStep = (content: HTMLElement) => {
        if (content.contains(document.activeElement)) {
            return;
        }
        if (!focusFirstInvalidField(content)) {
            header.current?.focus();
        }
    };

    return (
        <StyledAccordion
            square
            expanded={isOpen}
            disabled={steps.isStepLocked(stepId)}
            onChange={() => steps.toggleStep(stepId)}
            slotProps={{
                heading: { component: 'h2' },
                transition: { onEntered: focusOpenedStep },
            }}
        >
            <StyledAccordionSummary
                expandIcon={<ExpandMoreIcon />}
                ref={header}
                id={headerId}
                aria-controls={contentId}
                slotProps={{
                    content: {
                        sx: (theme) => ({
                            alignItems: 'center',
                            gap: theme.spacing(1.5),
                        }),
                    },
                }}
            >
                {steps.isSequential ? (
                    <>
                        <ScreenReaderOnly as='span'>
                            {isCompleted ? `${position}, completed` : position}
                        </ScreenReaderOnly>
                        <span aria-hidden>
                            <StepBadge
                                stepNumber={stepNumber}
                                isCompleted={isCompleted}
                                isOpen={isOpen}
                            />
                        </span>
                    </>
                ) : null}
                <StyledTitle>{title}</StyledTitle>
                {closedSummary ? (
                    <StyledSummary>
                        <Truncator title={closedSummary} arrow>
                            {closedSummary}
                        </Truncator>
                    </StyledSummary>
                ) : null}
            </StyledAccordionSummary>
            <StyledAccordionDetails
                data-numbered={steps.isSequential || undefined}
            >
                {children}
            </StyledAccordionDetails>
        </StyledAccordion>
    );
};
