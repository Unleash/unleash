import { BadDataError } from '../../error/index.js';
import type { UserSettingsSchema } from '../../openapi/spec/user-settings-schema.js';
import type { IUser } from '../../types/user.js';
import type {
    IUserSettingsStore,
    UserSettingRow,
} from './user-settings-store-type.js';

export const MAX_KEY_LENGTH = 512;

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

    constructor(userSettingsStore: IUserSettingsStore) {
        this.userSettingsStore = userSettingsStore;
    }

    async saveSettings(
        user: SettingsUser,
        settings: UserSettingsSchema['settings'],
    ): Promise<void> {
        this.validateKeyLengths(Object.keys(settings));
        if (!hasUserRow(user)) {
            return;
        }
        await this.userSettingsStore.upsert(user.id, toRows(settings));
    }

    private validateKeyLengths(keys: string[]): void {
        if (keys.some((key) => key.length > MAX_KEY_LENGTH)) {
            throw new BadDataError(
                `Setting keys can't be longer than ${MAX_KEY_LENGTH} characters.`,
            );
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
}
