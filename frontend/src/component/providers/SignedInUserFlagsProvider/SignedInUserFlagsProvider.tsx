import {
    createContext,
    type ReactNode,
    useContext,
    useEffect,
    useState,
} from 'react';
import { useAuthUser } from 'hooks/api/getters/useAuth/useAuthUser';
import useUiConfig from 'hooks/api/getters/useUiConfig/useUiConfig';
import type { IUiConfig } from 'interfaces/uiConfig';

// No default: a consumer outside the provider would otherwise read a value
// that never changes and wait forever.
const SignedInUserFlagsContext = createContext<boolean | undefined>(undefined);

const areFlagsForUser = (uiConfig: IUiConfig, userId: number) =>
    String(uiConfig.unleashContext?.userId) === String(userId);

// Just after sign-in, ui-config may still hold the flags from before sign-in.
// If the flags are already for this user, use them. If not, fetch ui-config
// one more time and use whatever comes back, even if it fails, so the app
// never waits forever.
const useAreFlagsReady = (): boolean => {
    const { user } = useAuthUser();
    const { uiConfig, loading, refetch } = useUiConfig();
    const [isRefetchSettled, setIsRefetchSettled] = useState(false);
    const userId = user?.id;
    const isSignedIn = userId !== undefined;
    const areForUser = isSignedIn && areFlagsForUser(uiConfig, userId);

    useEffect(() => {
        if (!isSignedIn) {
            setIsRefetchSettled(false);
            return;
        }
        if (areForUser || loading || isRefetchSettled) {
            return;
        }
        const markRefetchSettled = () => setIsRefetchSettled(true);
        refetch().then(markRefetchSettled, markRefetchSettled);
    }, [isSignedIn, areForUser, loading, isRefetchSettled, refetch]);

    return areForUser || (isSignedIn && isRefetchSettled);
};

export const SignedInUserFlagsProvider = ({
    children,
}: {
    children: ReactNode;
}) => {
    const areFlagsReady = useAreFlagsReady();

    return (
        <SignedInUserFlagsContext.Provider value={areFlagsReady}>
            {children}
        </SignedInUserFlagsContext.Provider>
    );
};

export const useAreFlagsForSignedInUser = (): boolean => {
    const areFlagsForSignedInUser = useContext(SignedInUserFlagsContext);
    if (areFlagsForSignedInUser === undefined) {
        throw new Error(
            'useAreFlagsForSignedInUser must be used within a SignedInUserFlagsProvider',
        );
    }
    return areFlagsForSignedInUser;
};
