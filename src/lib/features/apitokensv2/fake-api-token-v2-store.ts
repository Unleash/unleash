import { subMinutes } from 'date-fns';
import type {
    ApiTokenV2,
    ApiTokenV2WithVerifier,
    CreateApiTokenV2,
    IApiTokenV2Store,
} from './api-token-v2-types.js';

export class FakeApiTokenV2Store implements IApiTokenV2Store {
    private readonly tokens = new Map<string, ApiTokenV2WithVerifier>();

    countUserCreatedTokens(): Promise<number> {
        return Promise.resolve(this.tokens.size);
    }

    async create(
        token: CreateApiTokenV2,
        selector: string,
        verifier: string,
    ): Promise<ApiTokenV2> {
        const createdAt = new Date();
        const created = {
            ...token,
            selector,
            verifier,
            createdAt,
            secure: true,
        };
        this.tokens.set(selector, created);
        const { verifier: _verifier, ...publicToken } = created;
        return publicToken;
    }

    async deleteSystemCreatedTokensNotSeen(
        minutesSinceLastSeen: number,
    ): Promise<Omit<ApiTokenV2, 'projects'>[]> {
        const cutoff = subMinutes(new Date(), minutesSinceLastSeen);
        const deleted: Omit<ApiTokenV2, 'projects'>[] = [];

        for (const [selector, token] of this.tokens) {
            if (token.createdAt) continue;

            const last = token.seenAt;
            if (last && last < cutoff) {
                this.tokens.delete(selector);

                const { verifier: _v, ...rest } = token;
                deleted.push(rest);
            }
        }
        return deleted;
    }

    async getBySelector(selector: string) {
        return this.tokens.get(selector);
    }

    async getAllActive(): Promise<ApiTokenV2WithVerifier[]> {
        return [...this.tokens.values()].filter(
            (token) => !token.expiresAt || token.expiresAt > new Date(),
        );
    }

    async getUserDefinedTokens(
        appName?: string | string[],
    ): Promise<ApiTokenV2[]> {
        return [...this.tokens.values()]
            .filter(
                (token) =>
                    appName === undefined ||
                    [appName].flat().includes(token.appName ?? ''),
            )
            .map(({ verifier: _verifier, ...token }) => token);
    }

    async setExpiry(
        selector: string,
        expiresAt: Date,
    ): Promise<ApiTokenV2 | undefined> {
        const token = this.tokens.get(selector);
        if (!token) {
            return undefined;
        }
        token.expiresAt = expiresAt;
        const { verifier: _verifier, ...updated } = token;
        return updated;
    }

    async delete(selector: string): Promise<void> {
        this.tokens.delete(selector);
    }

    async deleteByEnvironment(environment: string): Promise<ApiTokenV2[]> {
        const deleted: ApiTokenV2[] = [];
        for (const [selector, token] of this.tokens) {
            if (token.environment === environment) {
                this.tokens.delete(selector);
                const { verifier: _verifier, ...publicToken } = token;
                deleted.push(publicToken);
            }
        }
        return deleted;
    }

    async markSeenAt(seenBySelector: ReadonlyMap<string, Date>): Promise<void> {
        for (const [selector, seenAt] of seenBySelector) {
            const token = this.tokens.get(selector);
            if (token && (!token.seenAt || token.seenAt < seenAt)) {
                token.seenAt = seenAt;
            }
        }
    }
}
