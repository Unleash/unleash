import { setNewNavigationEnabled } from 'hooks/useNewNavigation';

export const enableNewNavigation = () =>
    setNewNavigationEnabled(true, { isServerBacked: false });
