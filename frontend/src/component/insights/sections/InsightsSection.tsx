import { styled, Typography } from '@mui/material';
import { useStickyHeightAbove } from 'component/common/Sticky/useStickyHeightAbove';
import { useNewNavigation } from 'hooks/useNewNavigation';
import {
    forwardRef,
    type PropsWithChildren,
    type ReactNode,
    useState,
} from 'react';

const StyledSection = styled('section')(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(2),
}));

const SectionTitleRow = styled('div', {
    shouldForwardProp: (prop) => prop !== 'newNavigation',
})<{ newNavigation: boolean }>(({ theme, newNavigation }) => ({
    position: 'sticky',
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
    const [titleRow, setTitleRow] = useState<HTMLDivElement | null>(null);
    const stickyHeightAbove = useStickyHeightAbove(titleRow);

    return (
        <StyledSection ref={ref}>
            <SectionTitleRow
                ref={setTitleRow}
                newNavigation={newNavigation}
                style={{ top: stickyHeightAbove }}
            >
                <Typography variant='h2'>{title}</Typography>
                {HeaderActions}
            </SectionTitleRow>
            {children}
        </StyledSection>
    );
});
