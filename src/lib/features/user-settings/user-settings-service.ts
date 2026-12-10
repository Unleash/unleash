import type EventEmitter from 'events';
import { BadDataError } from '../../error/index.js';
import { throwExceedsLimitError } from '../../error/exceeds-limit-error.js';
import type { UserSettingsSchema } from '../../openapi/spec/user-settings-schema.js';
import type { IUser } from '../../types/user.js';
import type {
    IUserSettingsStore,
    UserSettingRow,
} from './user-settings-store-type.js';

export const MAX_KEY_LENGTH = 512;
export const MAX_ROWS_PER_USER = 1000;

type SettingsUser = Pick<IUser, 'id' | 'isAPI'>;

const hasUserRow = ({ id, isAPI }: SettingsUser) => !isAPI && id > 0;

const toRows = (settings: UserSettingsSchema['settings']): UserSettingRow[] =>
    Object.entries(settings).map(([key, { value, expiresAt }]) => ({
        key,
        value,
        expiresAt: expiresAt ? new Date(expiresAt) : null,
    }));

const toSettings = (rows: UserSettingRow[]): UserSettingsSchema['settings'] =>
    Object.fromEntries(
        rows.map(({ key, value, expiresAt }) => [
            key,
            expiresAt
                ? { value, expiresAt: expiresAt.toISOString() }
                : { value },
        ]),
    );

export class UserSettingsService {
    private userSettingsStore: IUserSettingsStore;

    private eventBus: EventEmitter;

    constructor(userSettingsStore: IUserSettingsStore, eventBus: EventEmitter) {
        this.userSettingsStore = userSettingsStore;
        this.eventBus = eventBus;
    }

    async saveSettings(
        user: SettingsUser,
        settings: UserSettingsSchema['settings'],
    ): Promise<void> {
        const keys = Object.keys(settings);
        this.validateKeyLengths(keys);
        if (!hasUserRow(user)) {
            return;
        }
        await this.validateRowCount(user.id, keys);
        await this.userSettingsStore.upsert(user.id, toRows(settings));
    }

    private validateKeyLengths(keys: string[]): void {
        if (keys.some((key) => key.length > MAX_KEY_LENGTH)) {
            throw new BadDataError(
                `Setting keys can't be longer than ${MAX_KEY_LENGTH} characters.`,
            );
        }
    }

    private async validateRowCount(
        userId: number,
        keys: string[],
    ): Promise<void> {
        const untouchedRows =
            await this.userSettingsStore.countActiveRowsWithKeysOtherThan(
                userId,
                keys,
            );
        if (untouchedRows + keys.length > MAX_ROWS_PER_USER) {
            throwExceedsLimitError(this.eventBus, {
                resource: 'user settings',
                limit: MAX_ROWS_PER_USER,
            });
        }
    }

    async getSettings(
        user: SettingsUser,
    ): Promise<UserSettingsSchema['settings']> {
        if (!hasUserRow(user)) {
            return {};
        }
        return toSettings(
            await this.userSettingsStore.getActiveSettingsForUser(user.id),
        );
    }

    async deleteExpiredSettings(): Promise<void> {
        await this.userSettingsStore.deleteExpired();
    }
}
