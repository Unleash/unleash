import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, screen, waitFor } from '@testing-library/react';
import { render } from 'utils/testRenderer';
import {
    recordSavedUserSettings,
    testServerRoute,
    testServerSetup,
} from 'utils/testServer';
import { getLocalStorageItem, setLocalStorageItem } from 'utils/storage';
import { toLocalStorageName } from 'utils/localStorageName';
import { useUiFlag } from './useUiFlag.ts';
import { useUserSettingState } from './useUserSettingState.ts';

const server = testServerSetup();

const KEY = 'testKey';
const setting = { key: KEY };

const storedValue = () => getLocalStorageItem(toLocalStorageName(KEY));

const enableUserSettings = (isEnabled: boolean) =>
    testServerRoute(server, '/api/admin/ui-config', {
        flags: { userSettings: isEnabled },
    });

const UserSettingsFlagProbe = () =>
    useUiFlag('userSettings') ? <span>userSettings on</span> : null;

const TestComponent = ({ timeToLive }: { timeToLive?: number }) => {
    const [value, setValue] = useUserSettingState<string>(
        setting,
        'defaultValue',
        timeToLive,
    );

    return (
        <>
            <UserSettingsFlagProbe />
            <button type='button' onClick={() => setValue('updatedValue')}>
                {value}
            </button>
        </>
    );
};

const AppendingComponent = () => {
    const [items, setItems] = useUserSettingState<string[]>(setting, []);

    return (
        <button
            type='button'
            onClick={() => {
                setItems((previous) => [...previous, 'first']);
                setItems((previous) => [...previous, 'second']);
            }}
        >
            {items.join(',') || 'empty'}
        </button>
    );
};

describe('useUserSettingState', () => {
    beforeEach(() => {
        window.localStorage.clear();
        enableUserSettings(false);
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('keeps the default value in memory without storing it', async () => {
        enableUserSettings(true);
        const saved = recordSavedUserSettings(server);

        render(<TestComponent />);
        await screen.findByText('userSettings on');

        expect(screen.getByText('defaultValue')).toBeInTheDocument();
        expect(storedValue()).toBeUndefined();
        expect(saved).toEqual([]);
    });

    it('starts from the value in local storage when there is one', () => {
        setLocalStorageItem(toLocalStorageName(KEY), 'storedValue');

        render(<TestComponent />);

        expect(screen.getByText('storedValue')).toBeInTheDocument();
    });

    it('starts from the value stored under the legacy name when there is no newer one', () => {
        const legacySetting = {
            ...setting,
            legacyLocalStorageName: 'legacy-setting',
        };
        setLocalStorageItem(legacySetting.legacyLocalStorageName, 'legacy');

        const { result } = renderHook(() =>
            useUserSettingState<string>(legacySetting, 'defaultValue'),
        );

        const [value] = result.current;
        expect(value).toBe('legacy');
    });

    it('stores a set value only in local storage when the userSettings flag is off', async () => {
        const saved = recordSavedUserSettings(server);
        render(<TestComponent />);

        screen.getByRole('button').click();

        expect(await screen.findByText('updatedValue')).toBeInTheDocument();
        expect(storedValue()).toBe('updatedValue');
        expect(saved).toEqual([]);
    });

    it('also saves a set value on the server when the userSettings flag is on', async () => {
        enableUserSettings(true);
        const saved = recordSavedUserSettings(server);
        render(<TestComponent />);
        await screen.findByText('userSettings on');

        screen.getByRole('button').click();

        expect(await screen.findByText('updatedValue')).toBeInTheDocument();
        expect(storedValue()).toBe('updatedValue');
        await waitFor(() =>
            expect(saved).toEqual([{ [KEY]: { value: 'updatedValue' } }]),
        );
    });

    it('sends the expiry time to the server when the setting has a time to live', async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
        enableUserSettings(true);
        const saved = recordSavedUserSettings(server);
        render(<TestComponent timeToLive={60_000} />);
        await screen.findByText('userSettings on');

        screen.getByRole('button').click();

        await waitFor(() =>
            expect(saved).toEqual([
                {
                    [KEY]: {
                        value: 'updatedValue',
                        expiresAt: '2026-01-01T00:01:00.000Z',
                    },
                },
            ]),
        );
    });

    it('keeps the stored value until its time to live has passed', async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
        render(<TestComponent timeToLive={60_000} />);

        screen.getByRole('button').click();
        await screen.findByText('updatedValue');

        vi.setSystemTime(new Date('2026-01-01T00:00:59.999Z'));
        expect(storedValue()).toBe('updatedValue');
        vi.setSystemTime(new Date('2026-01-01T00:01:00.001Z'));
        expect(storedValue()).toBeUndefined();
    });

    it('applies each updater function to the latest value', async () => {
        render(<AppendingComponent />);

        screen.getByRole('button').click();

        expect(await screen.findByText('first,second')).toBeInTheDocument();
        expect(storedValue()).toEqual(['first', 'second']);
    });

    it('applies an updater function to a value stored by another tab', async () => {
        render(<AppendingComponent />);
        setLocalStorageItem(toLocalStorageName(KEY), ['another tab']);

        screen.getByRole('button').click();

        expect(
            await screen.findByText('another tab,first,second'),
        ).toBeInTheDocument();
        expect(storedValue()).toEqual(['another tab', 'first', 'second']);
    });

    it('keeps earlier updates when the browser denies access to local storage', async () => {
        const denyAccess = () => {
            throw new Error('Access denied');
        };
        render(<AppendingComponent />);
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(denyAccess);
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(denyAccess);

        screen.getByRole('button').click();

        expect(await screen.findByText('first,second')).toBeInTheDocument();
    });

    it('keeps the setter stable across re-renders', () => {
        const { result, rerender } = renderHook(() =>
            useUserSettingState(setting, 'defaultValue'),
        );
        const [, setterFromFirstRender] = result.current;

        rerender();

        const [, setterFromSecondRender] = result.current;
        expect(setterFromSecondRender).toBe(setterFromFirstRender);
    });
});
