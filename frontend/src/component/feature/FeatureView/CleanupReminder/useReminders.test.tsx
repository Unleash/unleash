import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'utils/testRenderer';
import { recordSavedUserSettings, testServerSetup } from 'utils/testServer';
import { sessionRoutes } from 'utils/testSession';
import { serveUserSettings, WithUserSettings } from 'utils/testUserSettings';
import { useReminders } from './useReminders.ts';

const KEY = 'flag-reminders:v1';
const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-01-01T00:00:00.000Z').getTime();

const server = testServerSetup();
const { signIn } = sessionRoutes(server);

const TestComponent = ({
    days = 7,
    maxReminders = 50,
}: {
    days?: number;
    maxReminders?: number;
}) => {
    const { shouldShowReminder, snoozeReminder } = useReminders({
        days,
        maxReminders,
    });

    return (
        <div>
            <button type='button' onClick={() => snoozeReminder('test-flag')}>
                Snooze
            </button>
            <button
                type='button'
                onClick={() => snoozeReminder('test-flag-another')}
            >
                Snooze Another
            </button>
            <button
                type='button'
                onClick={() => snoozeReminder('test-flag-another', 365)}
            >
                Snooze Another For A Year
            </button>
            <button
                type='button'
                onClick={() => snoozeReminder('test-flag-third')}
            >
                Snooze Third
            </button>
            <div data-testid='result'>
                {shouldShowReminder('test-flag') ? 'yes' : 'no'}
            </div>
        </div>
    );
};

describe('useFlagReminders (integration)', () => {
    beforeEach(() => {
        window.localStorage.clear();
        vi.useFakeTimers({ toFake: ['Date'], now: NOW });
        signIn();
        serveUserSettings(server, { flags: { userSettings: false } });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('should show reminder when no snooze exists', () => {
        render(<TestComponent />);

        expect(screen.getByTestId('result').textContent).toBe('yes');
    });

    it('should not show reminder after snoozing', () => {
        render(<TestComponent />);
        fireEvent.click(screen.getByText('Snooze'));

        expect(screen.getByTestId('result').textContent).toBe('no');
    });

    it('should show reminder again after snooze expires', () => {
        const { rerender } = render(<TestComponent days={3} />);
        fireEvent.click(screen.getByText('Snooze'));

        // Advance 4 days
        vi.advanceTimersByTime(4 * 24 * 60 * 60 * 1000);
        rerender(<TestComponent days={3} />);

        expect(screen.getByTestId('result').textContent).toBe('yes');
    });

    it('should remove the snooze that ends first, not the oldest one', () => {
        render(<TestComponent maxReminders={2} />);
        fireEvent.click(screen.getByText('Snooze Another For A Year'));
        fireEvent.click(screen.getByText('Snooze'));
        fireEvent.click(screen.getByText('Snooze Third'));

        expect(screen.getByTestId('result').textContent).toBe('yes');
    });

    it('should keep the reminder just snoozed when all the others end later', () => {
        render(<TestComponent maxReminders={1} />);
        fireEvent.click(screen.getByText('Snooze Another For A Year'));
        fireEvent.click(screen.getByText('Snooze'));

        expect(screen.getByTestId('result').textContent).toBe('no');
    });

    it('should not drop another reminder when the same one is snoozed again', () => {
        render(<TestComponent maxReminders={2} />);
        fireEvent.click(screen.getByText('Snooze'));
        fireEvent.click(screen.getByText('Snooze Another'));
        fireEvent.click(screen.getByText('Snooze Another'));

        expect(screen.getByTestId('result').textContent).toBe('no');
    });

    const withUserSettings = () => (
        <WithUserSettings>
            <TestComponent />
        </WithUserSettings>
    );

    const renderWithUserSettings = async () => {
        const view = render(withUserSettings());
        await screen.findByTestId('result');
        return view;
    };

    it('should save a snooze to the server when user settings are on', async () => {
        serveUserSettings(server);
        const saved = recordSavedUserSettings(server);
        await renderWithUserSettings();

        fireEvent.click(screen.getByText('Snooze'));

        await waitFor(() =>
            expect(saved).toEqual([
                { [KEY]: { value: { 'test-flag': NOW + 7 * DAY_MS } } },
            ]),
        );
    });

    it('should hide a reminder snoozed in another browser until the snooze ends', async () => {
        serveUserSettings(server, {
            settings: {
                [KEY]: { value: { 'test-flag': NOW + 2 * DAY_MS } },
            },
        });
        const { rerender } = await renderWithUserSettings();
        expect(screen.getByTestId('result').textContent).toBe('no');

        vi.setSystemTime(NOW + 3 * DAY_MS);
        rerender(withUserSettings());

        expect(screen.getByTestId('result').textContent).toBe('yes');
    });
});
