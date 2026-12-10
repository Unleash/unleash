import type {
    IUserSettingsStore,
    UserSettingRow,
} from './user-settings-store-type.js';

export class FakeUserSettingsStore implements IUserSettingsStore {
    private rowsByUser = new Map<number, Map<string, UserSettingRow>>();

    private now: () => Date;

    constructor(now: () => Date) {
        this.now = now;
    }

    async upsert(userId: number, rows: UserSettingRow[]): Promise<void> {
        const userRows =
            this.rowsByUser.get(userId) ?? new Map<string, UserSettingRow>();
        for (const row of rows) {
            userRows.set(row.key, row);
        }
        this.rowsByUser.set(userId, userRows);
    }

    async getActiveSettingsForUser(userId: number): Promise<UserSettingRow[]> {
        const now = this.now();
        return this.getRows(userId).filter(
            ({ expiresAt }) => expiresAt === null || expiresAt > now,
        );
    }

    async countActiveRowsWithKeysOtherThan(
        userId: number,
        keys: string[],
    ): Promise<number> {
        const activeRows = await this.getActiveSettingsForUser(userId);
        return activeRows.filter(({ key }) => !keys.includes(key)).length;
    }

    async deleteExpired(): Promise<void> {
        const now = this.now();
        for (const userRows of this.rowsByUser.values()) {
            for (const [key, { expiresAt }] of userRows) {
                if (expiresAt !== null && expiresAt <= now) {
                    userRows.delete(key);
                }
            }
        }
    }

    getRows(userId: number): UserSettingRow[] {
        return [...(this.rowsByUser.get(userId)?.values() ?? [])];
    }
}
