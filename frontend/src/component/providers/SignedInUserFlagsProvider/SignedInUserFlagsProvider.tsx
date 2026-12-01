import {
    createContext,
    type ReactNode,
    useContext,
    useEffect,
    useState,
} from 'react';
import { useAuthDetails } from 'hooks/api/getters/useAuth/useAuthDetails';
import { useAuthUser } from 'hooks/api/getters/useAuth/useAuthUser';
import useUiConfig from 'hooks/api/getters/useUiConfig/useUiConfig';
import type { IUiConfig } from 'interfaces/uiConfig';

export const WAIT_FOR_FLAGS_TIMEOUT_MS = 5_000;

// No default: a consumer outside the provider would otherwise read a value
// that never changes and wait forever.
const SignedInUserFlagsContext = createContext<boolean | undefined>(undefined);

const areFlagsForUser = (uiConfig: IUiConfig, userId: number) =>
    String(uiConfig.unleashContext?.userId) === String(userId);

// Reports whether ui-config's flags were fetched for the current user session.
// When the session is new, it refetches ui-config once and reports ready when
// the refetch settles. The ui-config request has no timeout of its own, so it
// also reports ready WAIT_FOR_FLAGS_TIMEOUT_MS after the user is known.
const useAreFlagsReady = (): boolean => {
    const { user } = useAuthUser();
    const { authDetails } = useAuthDetails();
    const { uiConfig, loading, refetch } = useUiConfig();
    const [cachedFlags, setCachedFlags] = useState<'trusted' | 'stale'>(
        'trusted',
    );
    const [stoppedWaitingForUserId, setStoppedWaitingForUserId] =
        useState<number>();

    const userId = user?.id;
    const isSignedIn = userId !== undefined;
    // The user endpoint answers with either the signed-in user or, when no
    // one is signed in, authDetails: the ways to sign in. Only authDetails
    // means signed out. Having no user is not enough: there is no user while
    // the endpoint is still loading. Counting that as signed out would
    // refetch ui-config on every page load, even when the cached flags are
    // for the signed-in user.
    const isSignedOut = authDetails !== undefined;
    const wereFetchedForUser =
        isSignedIn &&
        cachedFlags === 'trusted' &&
        areFlagsForUser(uiConfig, userId);
    const hasStoppedWaiting = isSignedIn && stoppedWaitingForUserId === userId;
    const areReady = wereFetchedForUser || hasStoppedWaiting;
    const isWaiting = isSignedIn && !areReady;
    const mustRefetch = isWaiting && !loading;

    useEffect(() => {
        if (isSignedOut) {
            setCachedFlags('stale');
            setStoppedWaitingForUserId(undefined);
        }
    }, [isSignedOut]);

    useEffect(() => {
        if (!mustRefetch) {
            return;
        }
        let isCurrent = true;
        const stopWaiting = () => {
            if (isCurrent) {
                setStoppedWaitingForUserId(userId);
            }
        };
        refetch().then(stopWaiting, stopWaiting);
        return () => {
            isCurrent = false;
        };
    }, [mustRefetch, userId, refetch]);

    useEffect(() => {
        if (!isWaiting) {
            return;
        }
        const timeout = setTimeout(
            () => setStoppedWaitingForUserId(userId),
            WAIT_FOR_FLAGS_TIMEOUT_MS,
        );
        return () => clearTimeout(timeout);
    }, [isWaiting, userId]);

    return areReady;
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
