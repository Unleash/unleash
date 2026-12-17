import { Button, SvgIcon } from '@mui/material';
import SideNavigationIcon from 'assets/icons/menu/side-navigation.svg?react';
import { useNewNavigation } from 'hooks/useNewNavigation';
import { NavigationPopup } from '../../NavigationPopup/NavigationPopup.tsx';

export const NewNavigationPopup = () => {
    const {
        showOptInPopup,
        postponeOptInPopup,
        dismissOptInPopup,
        setEnabled,
    } = useNewNavigation();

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
                        onClick={() => setEnabled(true)}
                    >
                        Try it now
                    </Button>
                    <Button
                        color='inherit'
                        size='medium'
                        onClick={postponeOptInPopup}
                    >
                        Later
                    </Button>
                </>
            }
            dismissLabel='Dismiss new navigation popup'
            onDismiss={dismissOptInPopup}
        />
    );
};
