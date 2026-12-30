import { useContext } from 'react';
import { useUiFlag } from 'hooks/useUiFlag';
import { FlightRecorderContext } from 'contexts/FlightRecorderContext';
import { useUserSettingsStatus } from 'component/userSettings/UserSettingsProvider';

export const useCanRecordNavigation = () => {
    const isRecorderReady = useContext(FlightRecorderContext) !== null;
    const isServerBacked = Boolean(useUiFlag('userSettings'));
    const settingsStatus = useUserSettingsStatus();

    return isRecorderReady && (!isServerBacked || settingsStatus === 'loaded');
};
