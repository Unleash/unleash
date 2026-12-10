export type UserSettingRow = {
    key: string;
    value: unknown;
    expiresAt: Date | null;
};

export interface IUserSettingsStore {
    upsert(userId: number, rows: UserSettingRow[]): Promise<void>;
    getActiveSettingsForUser(userId: number): Promise<UserSettingRow[]>;
    countActiveRowsWithKeysOtherThan(
        userId: number,
        keys: string[],
    ): Promise<number>;
    deleteExpired(): Promise<void>;
}
