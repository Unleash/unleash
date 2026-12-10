import type EventEmitter from 'events';
import type { Db } from '../../db/db.js';
import { DB_TIME } from '../../metric-events.js';
import metricsHelper from '../../util/metrics-helper.js';
import type {
    IUserSettingsStore,
    UserSettingRow,
} from './user-settings-store-type.js';

const TABLE = 'user_settings';

export class UserSettingsStore implements IUserSettingsStore {
    private db: Db;

    private now: () => Date;

    private timer: (action: string) => (data?: unknown) => unknown;

    constructor(db: Db, eventBus: EventEmitter, now: () => Date) {
        this.db = db;
        this.now = now;
        this.timer = (action) =>
            metricsHelper.wrapTimer(eventBus, DB_TIME, {
                store: 'user-settings',
                action,
            });
    }

    async upsert(userId: number, rows: UserSettingRow[]): Promise<void> {
        if (rows.length === 0) {
            return;
        }
        const stopTimer = this.timer('upsert');
        const now = this.now();
        await this.db(TABLE)
            .insert(
                rows.map(({ key, value, expiresAt }) => ({
                    user_id: userId,
                    key,
                    // hand knex one json literal so arrays and null are stored as jsonb, not as pg arrays or SQL null
                    value: JSON.stringify(value),
                    expires_at: expiresAt,
                    created_at: now,
                    updated_at: now,
                })),
            )
            .onConflict(['user_id', 'key'])
            .merge(['value', 'expires_at', 'updated_at']);
        stopTimer();
    }

    private activeRowsOf(userId: number) {
        return this.db(TABLE)
            .where({ user_id: userId })
            .andWhere((notExpired) =>
                notExpired
                    .whereNull('expires_at')
                    .orWhere('expires_at', '>', this.now()),
            );
    }

    async getActiveSettingsForUser(userId: number): Promise<UserSettingRow[]> {
        const stopTimer = this.timer('getActiveSettingsForUser');
        const rows = await this.activeRowsOf(userId).select(
            'key',
            'value',
            'expires_at',
        );
        stopTimer();
        return rows.map(({ key, value, expires_at }) => ({
            key,
            value,
            expiresAt: expires_at,
        }));
    }

    async countActiveRowsWithKeysOtherThan(
        userId: number,
        keys: string[],
    ): Promise<number> {
        const stopTimer = this.timer('countActiveRowsWithKeysOtherThan');
        const [{ count }] = await this.activeRowsOf(userId)
            .whereNotIn('key', keys)
            .count('*');
        stopTimer();
        return Number(count);
    }

    async deleteExpired(): Promise<void> {
        const stopTimer = this.timer('deleteExpired');
        await this.db(TABLE).where('expires_at', '<=', this.now()).del();
        stopTimer();
    }
}
