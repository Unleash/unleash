import type { FC } from 'react';
import type { PopperPlacementType } from '@mui/material';
import { MenuHint } from 'component/common/MenuHint/MenuHint';
import { useNewNavigation } from 'hooks/useNewNavigation';

export const NavigationMenuHint: FC<{
    anchorEl: HTMLElement | null;
    placement: PopperPlacementType;
}> = ({ anchorEl, placement }) => {
    const { showMenuHint, dismissMenuHint } = useNewNavigation();

    return (
        <MenuHint
            open={showMenuHint && anchorEl !== null}
            anchorEl={anchorEl}
            placement={placement}
            onClose={dismissMenuHint}
        >
            You can switch between the new and the old navigation from here
            anytime
        </MenuHint>
    );
};
