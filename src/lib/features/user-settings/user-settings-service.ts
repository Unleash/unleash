import type EventEmitter from 'events';
import { BadDataError } from '../../error/index.js';
import { throwExceedsLimitError } from '../../error/exceeds-limit-error.js';
import type { Logger } from '../../logger.js';
import type { UserSettingsSchema } from '../../openapi/spec/user-settings-schema.js';
import type { IFlagResolver } from '../../types/experimental.js';
import type { IUnleashConfig } from '../../types/option.js';
import type { IUser } from '../../types/user.js';
import type {
    IUserSettingsStore,
    UserSettingRow,
} from './user-settings-store-type.js';

export const MAX_KEY_LENGTH = 512;
export const MAX_ROWS_PER_USER = 1000;
export const MAX_SAVE_SIZE_BYTES = 100 * 1024;

export const WARN_KEY_LENGTH = MAX_KEY_LENGTH / 2;
export const WARN_ROWS_PER_USER = MAX_ROWS_PER_USER / 2;
export const WARN_SAVE_SIZE_BYTES = MAX_SAVE_SIZE_BYTES / 2;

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

    private logger: Logger;

    private flagResolver: IFlagResolver;

    constructor(
        userSettingsStore: IUserSettingsStore,
        {
            eventBus,
            getLogger,
            flagResolver,
        }: Pick<IUnleashConfig, 'eventBus' | 'getLogger' | 'flagResolver'>,
    ) {
        this.userSettingsStore = userSettingsStore;
        this.eventBus = eventBus;
        this.flagResolver = flagResolver;
        this.logger = getLogger('user-settings-service.ts');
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
        await this.checkLimits(user.id, settings);
        await this.userSettingsStore.upsert(user.id, toRows(settings));
    }

    private async checkLimits(
        userId: number,
        settings: UserSettingsSchema['settings'],
    ): Promise<void> {
        const keys = Object.keys(settings);
        const activeKeys = new Set(
            await this.userSettingsStore.getActiveKeysForUser(userId),
        );
        const addedKeys = keys.filter((key) => !activeKeys.has(key));
        const rowCount = activeKeys.size + addedKeys.length;
        this.validateRowCount(rowCount);
        this.warnAboveHalfOfLimits(userId, {
            longestKeyLength: Math.max(0, ...keys.map((key) => key.length)),
            rowCount,
            addsRows: addedKeys.length > 0,
            saveSizeBytes: Buffer.byteLength(JSON.stringify({ settings })),
        });
    }

    private warnAboveHalfOfLimits(
        userId: number,
        {
            longestKeyLength,
            rowCount,
            addsRows,
            saveSizeBytes,
        }: {
            longestKeyLength: number;
            rowCount: number;
            addsRows: boolean;
            saveSizeBytes: number;
        },
    ): void {
        const sizes = [
            {
                name: 'key length',
                size: longestKeyLength,
                warnAbove: WARN_KEY_LENGTH,
                limit: MAX_KEY_LENGTH,
                unit: 'characters',
            },
            ...(addsRows
                ? [
                      {
                          name: 'settings per user',
                          size: rowCount,
                          warnAbove: WARN_ROWS_PER_USER,
                          limit: MAX_ROWS_PER_USER,
                          unit: 'rows',
                      },
                  ]
                : []),
            {
                name: 'save size',
                size: saveSizeBytes,
                warnAbove: WARN_SAVE_SIZE_BYTES,
                limit: MAX_SAVE_SIZE_BYTES,
                unit: 'bytes',
            },
        ];
        for (const { name, size, warnAbove, limit, unit } of sizes) {
            if (size > warnAbove) {
                this.logger.warn(
                    `User settings save is above half of the ${name} limit`,
                    { userId, size, limit, unit },
                );
            }
        }
    }

    private validateKeyLengths(keys: string[]): void {
        if (keys.some((key) => key.length > MAX_KEY_LENGTH)) {
            throw new BadDataError(
                `Setting keys can't be longer than ${MAX_KEY_LENGTH} characters.`,
            );
        }
    }

    private validateRowCount(rowCount: number): void {
        if (rowCount > MAX_ROWS_PER_USER) {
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
        if (!this.flagResolver.isEnabled('userSettings')) {
            return;
        }
        await this.userSettingsStore.deleteExpired();
    }
}
