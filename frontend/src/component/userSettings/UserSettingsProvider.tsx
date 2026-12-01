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
import type { ServerBackedKey } from './serverBackedKeys.ts';
import { type LoadSettingsResult, loadSettings } from './userSettingsClient.ts';

export type UserSettingsStatus = 'pending' | LoadSettingsResult['status'];

const UserSettingsStatusContext = createContext<UserSettingsStatus>('off');

const applyLoadedSettings = (
    result: LoadSettingsResult,
    keys: ServerBackedKey[],
) => {
    if (result.status === 'loaded') {
        applyServerSettings(result.settings, keys);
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
                applyLoadedSettings(result, keys);
                setStatus(result.status);
            }
        });
        return () => {
            isCurrent = false;
        };
    }, [areFlagsReady, isEnabled, keys]);

    return (
        <UserSettingsStatusContext.Provider value={status}>
            {children}
        </UserSettingsStatusContext.Provider>
    );
};

export const useUserSettingsStatus = () =>
    useContext(UserSettingsStatusContext);
