import useUiConfig from 'hooks/api/getters/useUiConfig/useUiConfig';
import type { INavigationMenuItem } from 'interfaces/route';
import { useCallback } from 'react';

export const useShowBadge = () => {
    const { isEnterprise } = useUiConfig();

    const showBadge = useCallback(
        (mode?: INavigationMenuItem['menu']['mode']) => {
            return (
                !isEnterprise() &&
                !mode?.includes('pro') &&
                Boolean(mode?.includes('enterprise'))
            );
        },
        [isEnterprise],
    );
    return showBadge;
};
