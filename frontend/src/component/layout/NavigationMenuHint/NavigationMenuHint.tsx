import type { FC, ReactNode } from 'react';
import type { PopperPlacementType } from '@mui/material';
import { MenuHint } from 'component/common/MenuHint/MenuHint';
import { useNewNavigation } from 'hooks/useNewNavigation';

export const NavigationMenuHint: FC<{
    anchorEl: HTMLElement | null;
    placement: PopperPlacementType;
    children: ReactNode;
}> = ({ anchorEl, placement, children }) => {
    const { showMenuHint, dismissMenuHint } = useNewNavigation();

    return (
        <MenuHint
            open={showMenuHint && anchorEl !== null}
            anchorEl={anchorEl}
            placement={placement}
            onClose={dismissMenuHint}
        >
            {children}
        </MenuHint>
    );
};
