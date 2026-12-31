import { Dialogue } from 'component/common/Dialogue/Dialogue';
import { Alert } from '@mui/material';
import { Checkbox, FormControlLabel } from '@mui/material';
import { PRODUCTION } from 'constants/environmentTypes';
import type { IFeatureToggle } from 'interfaces/featureToggle';
import { serverBackedSettings } from 'component/userSettings/serverBackedKeys';
import { readUserSetting } from 'utils/readUserSetting';
import type { Tracking } from 'utils/trackingEvents';
import { useTracking } from 'hooks/useTracking';
import { useUserSettingState } from 'hooks/useUserSettingState';
import { toggleProdGuardTracking } from './prodGuardTracking';

interface IFeatureStrategyProdGuardProps {
    open: boolean;
    onClick: () => void;
    onClose: () => void;
    label: string;
    loading: boolean;
    tracking?: Tracking;
}

interface IFeatureStrategyProdGuardSettings {
    hide: boolean;
}

const { settings: guardSettings } = serverBackedSettings.productionGuard;

const readProdGuardSettings = (): IFeatureStrategyProdGuardSettings =>
    (readUserSetting(guardSettings) as
        | IFeatureStrategyProdGuardSettings
        | undefined) ?? guardSettings.defaultValue;

const DontShowAgainCheckbox = () => {
    const [{ hide }, setSettings] =
        useUserSettingState<IFeatureStrategyProdGuardSettings>(
            guardSettings,
            guardSettings.defaultValue,
        );
    const trackToggleProdGuard = useTracking(toggleProdGuardTracking);

    const toggleHideSetting = () => {
        setSettings({ hide: !hide });
        trackToggleProdGuard('succeeded', { hidden: !hide });
    };

    return (
        <FormControlLabel
            label="Don't show again"
            control={<Checkbox checked={hide} onChange={toggleHideSetting} />}
        />
    );
};

export const FeatureStrategyProdGuard = ({
    open,
    onClose,
    onClick,
    label,
    loading,
    tracking,
}: IFeatureStrategyProdGuardProps) => {
    return (
        <Dialogue
            title='Changing production environment!'
            primaryButtonText={label}
            disabledPrimaryButton={loading}
            secondaryButtonText='Cancel'
            onClick={onClick}
            onClose={onClose}
            open={open}
            tracking={tracking}
        >
            <Alert severity='error'>
                WARNING. You are about to make changes to a production
                environment. These changes will affect your customers.
            </Alert>
            <p style={{ marginTop: '1rem' }}>
                Are you sure you want to proceed?
            </p>
            <DontShowAgainCheckbox />
        </Dialogue>
    );
};

// Check if the prod guard dialog should be enabled.
export const useFeatureStrategyProdGuard = (
    featureOrType: string | IFeatureToggle,
    environmentId?: string,
): boolean => {
    if (readProdGuardSettings().hide) {
        return false;
    }

    if (typeof featureOrType === 'string') {
        return featureOrType === PRODUCTION;
    }

    return featureOrType?.environments?.some(
        (environment) =>
            environment.name === environmentId &&
            environment.type === PRODUCTION,
    );
};

export const isProdGuardEnabled = (type: string) =>
    type === PRODUCTION && !readProdGuardSettings().hide;
