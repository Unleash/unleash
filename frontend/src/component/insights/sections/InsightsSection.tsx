import { styled, Typography } from '@mui/material';
import { useNewNavigation } from 'hooks/useNewNavigation';
import { forwardRef, type PropsWithChildren, type ReactNode } from 'react';

const StyledSection = styled('section')(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(2),
}));

const SectionTitleRow = styled('div', {
    shouldForwardProp: (prop) => prop !== 'newNavigation',
})<{ newNavigation: boolean }>(({ theme, newNavigation }) => ({
    position: 'sticky',
    top: 0,
    zIndex: theme.zIndex.sticky,
    paddingBlock: theme.spacing(2),
    background: newNavigation
        ? theme.palette.appShell.background
        : theme.palette.background.default,
    transition: 'padding 0.3s ease',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexFlow: 'row wrap',
    rowGap: theme.spacing(2),
}));

export const InsightsSection = forwardRef<
    HTMLElement,
    PropsWithChildren<{ title: string; filters?: ReactNode }>
>(({ title, children, filters: HeaderActions }, ref) => {
    const newNavigation = useNewNavigation().navigation === 'new';

    return (
        <StyledSection ref={ref}>
            <SectionTitleRow newNavigation={newNavigation}>
                <Typography variant='h2'>{title}</Typography>
                {HeaderActions}
            </SectionTitleRow>
            {children}
        </StyledSection>
    );
});
