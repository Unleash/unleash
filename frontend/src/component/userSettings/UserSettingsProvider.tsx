import {
    createContext,
    type ReactNode,
    useContext,
    useEffect,
    useState,
} from 'react';
import { useUiFlag } from 'hooks/useUiFlag';
import { useAreFlagsForSignedInUser } from 'component/providers/SignedInUserFlagsProvider/SignedInUserFlagsProvider';
import { applyServerSettings } from './applyServerSettings.ts';
import { copyLocalValues } from './copyLocalValues.ts';
import type { ServerBackedKey } from './serverBackedKeys.ts';
import { type LoadSettingsResult, loadSettings } from './userSettingsClient.ts';

export type UserSettingsStatus = 'pending' | LoadSettingsResult['status'];

const UserSettingsStatusContext = createContext<UserSettingsStatus>('off');

const applyLoadedSettings = (
    result: LoadSettingsResult,
    keys: ServerBackedKey[],
    isCopyEnabled: boolean,
) => {
    if (result.status !== 'loaded') {
        return;
    }
    applyServerSettings(result.settings, keys);
    if (isCopyEnabled) {
        void copyLocalValues({
            settings: result.settings,
            keys,
            now: Date.now(),
        });
    }
};

export const UserSettingsProvider = ({
    keys,
    children,
}: {
    keys: ServerBackedKey[];
    children: ReactNode;
}) => {
    const areFlagsReady = useAreFlagsForSignedInUser();
    const isEnabled = useUiFlag('userSettings');
    const isCopyEnabled = useUiFlag('userSettingsCopyLocalValues');
    const [status, setStatus] = useState<UserSettingsStatus>('pending');

    useEffect(() => {
        if (!areFlagsReady) {
            setStatus('pending');
            return;
        }
        if (!isEnabled) {
            setStatus('off');
            return;
        }
        let isCurrent = true;
        loadSettings().then((result) => {
            if (isCurrent) {
                applyLoadedSettings(result, keys, isCopyEnabled);
                setStatus(result.status);
            }
        });
        return () => {
            isCurrent = false;
        };
    }, [areFlagsReady, isEnabled, isCopyEnabled, keys]);

    return (
        <UserSettingsStatusContext.Provider value={status}>
            {children}
        </UserSettingsStatusContext.Provider>
    );
};

export const useUserSettingsStatus = () =>
    useContext(UserSettingsStatusContext);
