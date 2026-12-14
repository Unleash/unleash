import { type FC, useState } from 'react';
import { IconButton, styled } from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import { NavigationMenuHint } from 'component/layout/NavigationMenuHint/NavigationMenuHint';
import { TOP_ROW_HEIGHT } from '../appShellStyles.ts';
import { PageBreadcrumbs } from './PageBreadcrumbs.tsx';

const StyledRow = styled('div')(({ theme }) => ({
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(2),
    height: TOP_ROW_HEIGHT,
}));

// Cancels the IconButton padding so the icon lines up with the page content below.
const StyledMenuButton = styled(IconButton)(({ theme }) => ({
    marginLeft: theme.spacing(-1),
}));

export const PageHeaderRow: FC<{ onOpenNavigation?: () => void }> = ({
    onOpenNavigation,
}) => {
    const [buttonEl, setButtonEl] = useState<HTMLButtonElement | null>(null);

    return (
        <StyledRow>
            {onOpenNavigation ? (
                <>
                    <StyledMenuButton
                        ref={setButtonEl}
                        aria-label='Open navigation'
                        onClick={onOpenNavigation}
                    >
                        <MenuIcon />
                    </StyledMenuButton>
                    {/* The Settings menu that holds the navigation toggle
                        is inside the drawer this button opens. */}
                    <NavigationMenuHint
                        anchorEl={buttonEl}
                        placement='bottom-start'
                    >
                        You can switch between the new and the old navigation
                        from the settings menu anytime
                    </NavigationMenuHint>
                </>
            ) : null}
            <PageBreadcrumbs />
        </StyledRow>
    );
};
