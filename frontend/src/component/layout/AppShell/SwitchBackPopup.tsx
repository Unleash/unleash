import { Button } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import { useNewNavigation } from 'hooks/useNewNavigation';
import { useTracking } from 'hooks/useTracking';
import { useTrackNavigationShown } from '../useTrackNavigationShown.ts';
import { toggleNewNavigationTracking } from '../navigationTracking.ts';
import { NavigationPopup } from '../NavigationPopup/NavigationPopup.tsx';

export const SwitchBackPopup = () => {
    const { showSwitchBackPopup, dismissSwitchBackPopup, switchBack } =
        useNewNavigation();
    const trackToggle = useTracking(
        toggleNewNavigationTracking('switch-back-popup'),
    );

    useTrackNavigationShown(
        showSwitchBackPopup ? 'switch-back-popup' : undefined,
        () => trackToggle('opened'),
    );

    if (!showSwitchBackPopup) {
        return null;
    }

    return (
        <NavigationPopup
            icon={<CheckIcon />}
            iconTone='success'
            title='You are using the new navigation'
            description='Changed your mind? Switch back here or from your settings menu.'
            actions={
                <Button
                    variant='outlined'
                    color='inherit'
                    size='small'
                    sx={{ borderColor: 'currentColor' }}
                    onClick={() => {
                        trackToggle('succeeded', { newState: 'classic' });
                        switchBack();
                    }}
                >
                    Switch back
                </Button>
            }
            dismissLabel='Dismiss switch back popup'
            onDismiss={() => {
                trackToggle('dismissed', { method: 'close-icon' });
                dismissSwitchBackPopup();
            }}
        />
    );
};
