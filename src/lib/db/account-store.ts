import type { Logger, LogProvider } from '../logger.js';
import User from '../types/user.js';

import NotFoundError from '../error/notfound-error.js';
import type { IUserLookup } from '../types/stores/user-store.js';
import type { IAdminCount } from '../types/stores/account-store.js';
import type { IAccountStore, MinimalUser } from '../types/index.js';
import type { Db } from './db.js';
import type {
    AccountTokenReference,
    AccountTokenWithVerifier,
} from '../types/stores/account-store.js';

const TABLE = 'users';

const USER_COLUMNS_PUBLIC = [
    'id',
    'name',
    'username',
    'email',
    'image_url',
    'seen_at',
    'is_service',
];

const USER_COLUMNS = [...USER_COLUMNS_PUBLIC, 'login_attempts', 'created_at'];

const emptify = (value) => {
    if (!value) {
        return undefined;
    }
    return value;
};

const safeToLower = (s?: string) => (s ? s.toLowerCase() : s);

const rowToUser = (row) => {
    if (!row) {
        throw new NotFoundError('No user found');
    }
    return new User({
        id: row.id,
        name: emptify(row.name),
        username: emptify(row.username),
        email: emptify(row.email),
        imageUrl: emptify(row.image_url),
        loginAttempts: row.login_attempts,
        seenAt: row.seen_at,
        createdAt: row.created_at,
        isService: row.is_service,
    });
};

const rowToTokenAccount = (row): User => {
    const account = rowToUser(row);
    account.accountToken = {
        id: row.account_token_id,
        type: emptify(row.account_token_type),
    };
    return account;
};

export class AccountStore implements IAccountStore {
    private db: Db;

    private logger: Logger;

    constructor(db: Db, getLogger: LogProvider) {
        this.db = db;
        this.logger = getLogger('account-store.ts');
    }

    buildSelectAccount(q: IUserLookup): any {
        const query = this.activeAccounts();
        if (q.id) {
            return query.where('id', q.id);
        }
        if (q.email) {
            return query.where('email', safeToLower(q.email));
        }
        if (q.username) {
            return query.where('username', q.username);
        }
        throw new Error('Can only find users with id, username or email.');
    }

    activeAccounts(): any {
        return this.db(TABLE).where({
            deleted_at: null,
            is_system: false,
        });
    }

    async hasAccount(idQuery: IUserLookup): Promise<number | undefined> {
        const query = this.buildSelectAccount(idQuery);
        const item = await query.first('id');
        return item ? item.id : undefined;
    }

    async getAll(): Promise<User[]> {
        const users = await this.activeAccounts().select(USER_COLUMNS);
        return users.map(rowToUser);
    }

    async search(query: string): Promise<User[]> {
        const users = await this.activeAccounts()
            .select(USER_COLUMNS_PUBLIC)
            .where('name', 'ILIKE', `%${query}%`)
            .orWhere('username', 'ILIKE', `${query}%`)
            .orWhere('email', 'ILIKE', `${query}%`);
        return users.map(rowToUser);
    }

    async getAllWithId(userIdList: number[]): Promise<User[]> {
        const users = await this.activeAccounts()
            .select(USER_COLUMNS_PUBLIC)
            .whereRaw('id = ANY(?::int[])', [userIdList]);
        return users.map(rowToUser);
    }

    async getByQuery(idQuery: IUserLookup): Promise<User> {
        const row = await this.buildSelectAccount(idQuery).first(USER_COLUMNS);
        return rowToUser(row);
    }

    async delete(id: number): Promise<void> {
        return this.activeAccounts()
            .where({ id })
            .update({
                deleted_at: new Date(),
                email: null,
                username: null,
                name: this.db.raw('name || ?', '(Deleted)'),
            });
    }

    async deleteAll(): Promise<void> {
        await this.activeAccounts().del();
    }

    async count(): Promise<number> {
        return this.activeAccounts()
            .count('*')
            .then((res) => Number(res[0].count));
    }

    destroy(): void {}

    async exists(id: number): Promise<boolean> {
        const result = await this.db.raw(
            `SELECT EXISTS (SELECT 1 FROM ${TABLE} WHERE id = ? and deleted_at = null) AS present`,
            [id],
        );
        const { present } = result.rows[0];
        return present;
    }

    async get(id: number): Promise<User> {
        const row = await this.activeAccounts().where({ id }).first();
        return rowToUser(row);
    }

    private getAccountByTokenQuery() {
        return this.activeAccounts()
            .select(USER_COLUMNS.map((column) => `${TABLE}.${column}`))
            .select(
                'personal_access_tokens.id as account_token_id',
                'personal_access_tokens.type as account_token_type',
            )
            .leftJoin(
                'personal_access_tokens',
                'personal_access_tokens.user_id',
                `${TABLE}.id`,
            );
    }

    async getAccountByPersonalAccessToken(
        secret: string,
    ): Promise<User | undefined> {
        const row = await this.getAccountByTokenQuery()
            .where('secret', secret)
            .whereNull('selector')
            .andWhere('expires_at', '>', 'now()')
            .first();
        return row ? rowToTokenAccount(row) : undefined;
    }

    async getAccountByTokenSelector(
        selector: string,
    ): Promise<AccountTokenWithVerifier | undefined> {
        const row = await this.getAccountByTokenQuery()
            .select('personal_access_tokens.verifier')
            .where('selector', selector)
            .andWhere('expires_at', '>', 'now()')
            .first();
        return row
            ? { account: rowToTokenAccount(row), verifier: row.verifier }
            : undefined;
    }

    async markSeenAt(tokens: AccountTokenReference[]): Promise<void> {
        if (tokens.length === 0) {
            return;
        }

        const now = new Date();
        const legacySecrets = tokens
            .filter((token) => token.version === 'v1')
            .map((token) => token.secret);
        const selectors = tokens
            .filter((token) => token.version === 'v2')
            .map((token) => token.selector);

        if (legacySecrets.length === 0 && selectors.length === 0) {
            return;
        }
        try {
            const query = this.db('personal_access_tokens');
            if (legacySecrets.length > 0 && selectors.length > 0) {
                query.where((builder) =>
                    builder
                        .whereIn('secret', legacySecrets)
                        .orWhereIn('selector', selectors),
                );
            } else if (legacySecrets.length > 0) {
                query.whereIn('secret', legacySecrets);
            } else if (selectors.length > 0) {
                query.whereIn('selector', selectors);
            }
            await query.update({ seen_at: now });
        } catch (err) {
            this.logger.error('Could not update lastSeen, error: ', err);
        }
    }

    async getAdminCount(): Promise<IAdminCount> {
        const adminCount = await this.activeAccounts()
            .join('role_user as ru', 'users.id', 'ru.user_id')
            .where(
                'ru.role_id',
                '=',
                this.db.raw('(SELECT id FROM roles WHERE name = ?)', ['Admin']),
            )
            .select(
                this.db.raw(
                    'COUNT(CASE WHEN users.password_hash IS NOT NULL AND users.is_service = false THEN 1 END)::integer AS password',
                ),
                this.db.raw(
                    'COUNT(CASE WHEN users.password_hash IS NULL AND users.is_service = false THEN 1 END)::integer AS no_password',
                ),
                this.db.raw(
                    'COUNT(CASE WHEN users.is_service = true THEN 1 END)::integer AS service',
                ),
            );

        return {
            password: adminCount[0].password,
            noPassword: adminCount[0].no_password,
            service: adminCount[0].service,
        };
    }

    async getAdmins(): Promise<MinimalUser[]> {
        const rowToAdminUser = (row) => {
            const user = rowToUser(row);
            return {
                id: user.id,
                name: user.name,
                username: user.username,
                email: user.email,
                imageUrl: user.imageUrl,
            };
        };

        const admins = await this.activeAccounts()
            .join('role_user as ru', 'users.id', 'ru.user_id')
            .where(
                'ru.role_id',
                '=',
                this.db.raw('(SELECT id FROM roles WHERE name = ?)', ['Admin']),
            )
            .andWhereNot('users.is_service', true)
            .select(
                'users.id',
                'users.name',
                'users.username',
                'users.email',
                'users.image_url',
            );

        return admins.map(rowToAdminUser);
    }
}
