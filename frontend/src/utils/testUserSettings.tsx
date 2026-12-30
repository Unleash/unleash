import type { ReactNode } from 'react';
import type { SetupServer } from 'msw/node';
import { SignedInUserFlagsProvider } from 'component/providers/SignedInUserFlagsProvider/SignedInUserFlagsProvider';
import { serverBackedKeys } from 'component/userSettings/serverBackedKeys';
import type { UserSettings } from 'component/userSettings/userSettingsClient';
import {
    UserSettingsProvider,
    useUserSettingsStatus,
} from 'component/userSettings/UserSettingsProvider';
import type { UiFlags } from 'interfaces/uiConfig';
import { testServerRoute } from './testServer';
import { SIGNED_IN_USER_ID } from './testSession';

type SavedUserSettings = {
    flags?: Partial<UiFlags>;
    settings?: UserSettings;
};

export const serveUserSettings = (
    server: SetupServer,
    { flags, settings = {} }: SavedUserSettings = {},
) => {
    testServerRoute(server, '/api/admin/ui-config', {
        flags: { userSettings: true, ...flags },
        unleashContext: { userId: String(SIGNED_IN_USER_ID) },
    });
    testServerRoute(server, '/api/admin/user/settings', { settings });
};

const OnceSettingsLoad = ({ children }: { children: ReactNode }) =>
    useUserSettingsStatus() === 'loaded' ? children : null;

export const WithUserSettings = ({ children }: { children: ReactNode }) => (
    <SignedInUserFlagsProvider>
        <UserSettingsProvider keys={serverBackedKeys}>
            <OnceSettingsLoad>{children}</OnceSettingsLoad>
        </UserSettingsProvider>
    </SignedInUserFlagsProvider>
);
