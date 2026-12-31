import { beforeEach, expect, test } from 'vitest';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { render } from 'utils/testRenderer';
import { recordSavedUserSettings, testServerSetup } from 'utils/testServer';
import { sessionRoutes } from 'utils/testSession';
import { serveUserSettings, WithUserSettings } from 'utils/testUserSettings';
import { setLocalStorageItem } from 'utils/storage';
import {
    HelpButtonHintProvider,
    useHelpButtonHint,
} from './HelpButtonHintContext.tsx';

const GET_STARTED_KEY = 'help-button-hint-seen:get-started:v1';
const INTRO_CLOSED_KEY = 'help-button-hint-seen:intro-closed:v1';

const server = testServerSetup();
const { signIn } = sessionRoutes(server);

const Probe = () => {
    const { activeHint, showHint, dismissHint } = useHelpButtonHint();
    return (
        <div>
            <span data-testid='active'>{activeHint ?? 'none'}</span>
            <button type='button' onClick={() => showHint('get-started')}>
                show get-started
            </button>
            <button type='button' onClick={() => showHint('intro-closed')}>
                show intro-closed
            </button>
            <button
                type='button'
                onClick={() => activeHint && dismissHint(activeHint)}
            >
                dismiss
            </button>
        </div>
    );
};

const renderProbe = async (settingsStatus: 'off' | 'loaded' = 'off') => {
    const probe = (
        <HelpButtonHintProvider>
            <Probe />
        </HelpButtonHintProvider>
    );
    const view = render(
        settingsStatus === 'loaded' ? (
            <WithUserSettings>{probe}</WithUserSettings>
        ) : (
            probe
        ),
    );
    await screen.findByTestId('active');
    return view;
};

beforeEach(() => {
    window.localStorage.clear();
    signIn();
    serveUserSettings(server, { flags: { userSettings: false } });
});

test('replaces the active hint when a second one is shown', async () => {
    await renderProbe();

    await userEvent.click(
        screen.getByRole('button', { name: 'show get-started' }),
    );
    expect(screen.getByTestId('active')).toHaveTextContent('get-started');

    await userEvent.click(
        screen.getByRole('button', { name: 'show intro-closed' }),
    );
    expect(screen.getByTestId('active')).toHaveTextContent('intro-closed');
});

test('stays hidden on remount for a kind the user already dismissed', async () => {
    const saved = recordSavedUserSettings(server);
    const { unmount } = await renderProbe();
    await userEvent.click(
        screen.getByRole('button', { name: 'show get-started' }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'dismiss' }));
    unmount();

    await renderProbe();
    await userEvent.click(
        screen.getByRole('button', { name: 'show get-started' }),
    );
    expect(screen.getByTestId('active')).toHaveTextContent('none');
    expect(saved).toEqual([]);
});

test('closes on window resize without dismissing so the popper never strands from its anchor', async () => {
    serveUserSettings(server);
    const saved = recordSavedUserSettings(server);
    await renderProbe('loaded');
    await userEvent.click(
        screen.getByRole('button', { name: 'show get-started' }),
    );
    expect(screen.getByTestId('active')).toHaveTextContent('get-started');

    act(() => {
        window.dispatchEvent(new Event('resize'));
    });

    expect(screen.getByTestId('active')).toHaveTextContent('none');

    await userEvent.click(
        screen.getByRole('button', { name: 'show get-started' }),
    );
    expect(screen.getByTestId('active')).toHaveTextContent('get-started');
    expect(saved).toEqual([]);
});

test('dismisses one kind without silencing the others', async () => {
    const { unmount } = await renderProbe();
    await userEvent.click(
        screen.getByRole('button', { name: 'show get-started' }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'dismiss' }));
    unmount();

    await renderProbe();
    await userEvent.click(
        screen.getByRole('button', { name: 'show intro-closed' }),
    );
    expect(screen.getByTestId('active')).toHaveTextContent('intro-closed');
});

test('stays hidden for a kind dismissed in another browser', async () => {
    serveUserSettings(server, {
        settings: { [INTRO_CLOSED_KEY]: { value: true } },
    });
    await renderProbe('loaded');

    await userEvent.click(
        screen.getByRole('button', { name: 'show intro-closed' }),
    );
    expect(screen.getByTestId('active')).toHaveTextContent('none');

    await userEvent.click(
        screen.getByRole('button', { name: 'show get-started' }),
    );
    expect(screen.getByTestId('active')).toHaveTextContent('get-started');
});

test.each([
    { kind: 'get-started', key: GET_STARTED_KEY },
    { kind: 'intro-closed', key: INTRO_CLOSED_KEY },
])('stays hidden for $kind dismissed under the legacy name', async ({
    kind,
    key,
}) => {
    setLocalStorageItem(key, true);
    await renderProbe();

    await userEvent.click(screen.getByRole('button', { name: `show ${kind}` }));

    expect(screen.getByTestId('active')).toHaveTextContent('none');
});
