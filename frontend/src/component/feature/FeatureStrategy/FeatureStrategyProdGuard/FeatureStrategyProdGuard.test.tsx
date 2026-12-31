import { useState } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { render } from 'utils/testRenderer';
import { recordSavedUserSettings, testServerSetup } from 'utils/testServer';
import { sessionRoutes } from 'utils/testSession';
import { serveUserSettings, WithUserSettings } from 'utils/testUserSettings';
import { setLocalStorageItem } from 'utils/storage';
import { toLocalStorageName } from 'utils/localStorageName';
import { PRODUCTION } from 'constants/environmentTypes';
import {
    FeatureStrategyProdGuard,
    isProdGuardEnabled,
    useFeatureStrategyProdGuard,
} from './FeatureStrategyProdGuard.tsx';

const KEY = 'useFeatureStrategyProdGuardSettings:v2';
const LOCAL_STORAGE_NAME = toLocalStorageName(KEY);

const server = testServerSetup();
const { signIn } = sessionRoutes(server);

const Guards = () => {
    const isStrategyGuarded = useFeatureStrategyProdGuard(PRODUCTION);
    const isToggleGuarded = isProdGuardEnabled(PRODUCTION);
    const [open, setOpen] = useState(true);
    return (
        <>
            <p>saving a strategy: {isStrategyGuarded ? 'guarded' : 'free'}</p>
            <p>toggling: {isToggleGuarded ? 'guarded' : 'free'}</p>
            <button type='button' onClick={() => setOpen(true)}>
                open the guard
            </button>
            <FeatureStrategyProdGuard
                open={open}
                onClick={() => {}}
                onClose={() => setOpen(false)}
                label='Save strategy'
                loading={false}
            />
        </>
    );
};

const renderGuards = async (settingsStatus: 'off' | 'loaded') => {
    const view = render(
        settingsStatus === 'loaded' ? (
            <WithUserSettings>
                <Guards />
            </WithUserSettings>
        ) : (
            <Guards />
        ),
    );
    await screen.findByText(/saving a strategy/);
    return view;
};

const dontShowAgain = () =>
    screen.getByRole('checkbox', { name: "Don't show again" });

const expectGuards = (state: 'guarded' | 'free') => {
    expect(screen.getByText(`saving a strategy: ${state}`)).toBeInTheDocument();
    expect(screen.getByText(`toggling: ${state}`)).toBeInTheDocument();
};

describe('FeatureStrategyProdGuard', () => {
    beforeEach(() => {
        window.localStorage.clear();
        signIn();
        serveUserSettings(server, { flags: { userSettings: false } });
    });

    it('saves each change of the choice once when user settings are on', async () => {
        serveUserSettings(server);
        const saved = recordSavedUserSettings(server);
        await renderGuards('loaded');
        expectGuards('guarded');

        await userEvent.click(dontShowAgain());
        expect(dontShowAgain()).toBeChecked();
        await waitFor(() =>
            expect(saved).toEqual([{ [KEY]: { value: { hide: true } } }]),
        );

        await userEvent.click(dontShowAgain());
        expect(dontShowAgain()).not.toBeChecked();
        await waitFor(() =>
            expect(saved).toEqual([
                { [KEY]: { value: { hide: true } } },
                { [KEY]: { value: { hide: false } } },
            ]),
        );
    });

    it('remembers the choice only in the browser when user settings are off', async () => {
        const saved = recordSavedUserSettings(server);
        const { unmount } = await renderGuards('off');
        await userEvent.click(dontShowAgain());
        unmount();

        await renderGuards('off');

        expectGuards('free');
        expect(saved).toEqual([]);
    });

    it('skips the guard when the choice was made in another browser', async () => {
        serveUserSettings(server, {
            settings: { [KEY]: { value: { hide: true } } },
        });

        await renderGuards('loaded');

        expectGuards('free');
    });

    it('uses the choice made in another tab when it opens again', async () => {
        serveUserSettings(server);
        const saved = recordSavedUserSettings(server);
        await renderGuards('loaded');
        await userEvent.click(dontShowAgain());
        await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        await waitFor(() =>
            expect(screen.queryByRole('checkbox')).not.toBeInTheDocument(),
        );
        setLocalStorageItem(LOCAL_STORAGE_NAME, { hide: false });

        await userEvent.click(
            screen.getByRole('button', { name: 'open the guard' }),
        );
        expect(dontShowAgain()).not.toBeChecked();

        await userEvent.click(dontShowAgain());
        expect(dontShowAgain()).toBeChecked();
        await waitFor(() =>
            expect(saved).toEqual([
                { [KEY]: { value: { hide: true } } },
                { [KEY]: { value: { hide: true } } },
            ]),
        );
    });
});
