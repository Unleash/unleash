import { isAfter, addDays } from 'date-fns';
import { serverBackedSettings } from 'component/userSettings/serverBackedKeys';
import { useUserSettingState } from 'hooks/useUserSettingState';

type FlagReminderMap = Record<string, number>; // timestamp in ms

const { snoozedUntil: remindersSetting } =
    serverBackedSettings.cleanupReminders;
const MAX_REMINDERS = 50;
const DAYS = 7;

export const useReminders = ({
    days = DAYS,
    maxReminders = MAX_REMINDERS,
}: {
    days?: number;
    maxReminders?: number;
} = {}) => {
    const [reminders, setReminders] = useUserSettingState<FlagReminderMap>(
        remindersSetting,
        remindersSetting.defaultValue,
    );

    const shouldShowReminder = (key: string): boolean => {
        const snoozedUntil = reminders[key];
        return !snoozedUntil || isAfter(new Date(), new Date(snoozedUntil));
    };

    const snoozeReminder = (key: string, snoozeDays: number = days) => {
        const snoozedUntil = addDays(new Date(), snoozeDays).getTime();

        setReminders((prev) => {
            const { [key]: _previousSnooze, ...others } = prev;
            const othersByEndTime = Object.entries(others).sort(
                (a, b) => a[1] - b[1],
            );

            const entries: [string, number][] = [
                ...othersByEndTime,
                [key, snoozedUntil],
            ];

            // Drop the snoozes that end first, but never the one just made
            return Object.fromEntries(entries.slice(-maxReminders));
        });
    };

    return {
        shouldShowReminder,
        snoozeReminder,
    };
};
