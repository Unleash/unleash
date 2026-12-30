import { Button, SvgIcon } from '@mui/material';
import SideNavigationIcon from 'assets/icons/menu/side-navigation.svg?react';
import { useNewNavigation } from 'hooks/useNewNavigation';
import { useTracking } from 'hooks/useTracking';
import { useTrackNavigationShown } from '../../useTrackNavigationShown.ts';
import { toggleNewNavigationTracking } from '../../navigationTracking.ts';
import { NavigationPopup } from '../../NavigationPopup/NavigationPopup.tsx';

export const NewNavigationPopup = () => {
    const {
        showOptInPopup,
        postponeOptInPopup,
        dismissOptInPopup,
        setEnabled,
    } = useNewNavigation();
    const trackToggle = useTracking(
        toggleNewNavigationTracking('opt-in-popup'),
    );

    useTrackNavigationShown(showOptInPopup ? 'opt-in-popup' : undefined, () =>
        trackToggle('opened'),
    );

    if (!showOptInPopup) {
        return null;
    }

    return (
        <NavigationPopup
            icon={<SvgIcon component={SideNavigationIcon} inheritViewBox />}
            iconTone='primary'
            title='New navigation available'
            description='Simpler navigation and room for new features. You can switch back any time.'
            actions={
                <>
                    <Button
                        variant='contained'
                        size='medium'
                        onClick={() => {
                            trackToggle('succeeded', { newState: 'new' });
                            setEnabled(true);
                        }}
                    >
                        Try it now
                    </Button>
                    <Button
                        color='inherit'
                        size='medium'
                        onClick={() => {
                            trackToggle('dismissed', {
                                method: 'cancel-button',
                            });
                            postponeOptInPopup();
                        }}
                    >
                        Later
                    </Button>
                </>
            }
            dismissLabel='Dismiss new navigation popup'
            onDismiss={() => {
                trackToggle('dismissed', { method: 'close-icon' });
                dismissOptInPopup();
            }}
        />
    );
};
