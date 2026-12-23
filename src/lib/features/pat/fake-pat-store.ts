import type {
    IPatStore,
    AccountTokenForAudit,
    PersistedAccountTokenCredential,
    AccountTokenType,
} from './pat-store-type.js';
import type { CreatePatSchema, PatSchema } from '../../openapi/index.js';
import NotFoundError from '../../error/notfound-error.js';

export default class FakePatStore implements IPatStore {
    private pats: AccountTokenForAudit[] = [];

    private nextId = 1;

    async create(
        pat: CreatePatSchema,
        credential: PersistedAccountTokenCredential,
        userId: number,
        type: AccountTokenType | undefined,
    ): Promise<PatSchema> {
        const newPat: PatSchema = {
            id: this.nextId++,
            description: pat.description,
            expiresAt: pat.expiresAt,
            userId,
            createdAt: new Date().toISOString(),
            seenAt: undefined,
            type: type ?? null,
        };
        this.pats.push(
            credential.selector
                ? { ...newPat, secure: true, selector: credential.selector }
                : { ...newPat, secure: false },
        );
        return newPat;
    }

    /** Records that the PAT was used, as authentication does in the real store. */
    markSeen(id: number, seenAt: Date): void {
        this.pats = this.pats.map((pat) =>
            pat.id === id ? { ...pat, seenAt: seenAt.toISOString() } : pat,
        );
    }

    /** Sets when the PAT was created. The real store stamps it on insert. */
    setCreatedAt(id: number, createdAt: Date): void {
        this.pats = this.pats.map((pat) =>
            pat.id === id
                ? { ...pat, createdAt: createdAt.toISOString() }
                : pat,
        );
    }

    async delete(key: number): Promise<void> {
        this.pats = this.pats.filter((p) => p.id !== key);
    }

    async deleteForUser(
        id: number,
        userId: number,
    ): Promise<AccountTokenForAudit | undefined> {
        const pat = this.pats.find((p) => p.id === id && p.userId === userId);
        if (pat) {
            this.pats = this.pats.filter((p) => p.id !== id);
        }
        return pat;
    }

    async deleteByType(type: AccountTokenType): Promise<number> {
        const countBefore = this.pats.length;
        this.pats = this.pats.filter((pat) => pat.type !== type);
        return countBefore - this.pats.length;
    }

    async deleteAll(): Promise<void> {
        this.pats = [];
    }

    destroy(): void {}

    async exists(key: number): Promise<boolean> {
        return this.pats.some((p) => p.id === key);
    }

    async existsWithDescriptionByUser(
        description: string,
        userId: number,
    ): Promise<boolean> {
        return this.pats.some(
            (pat) => pat.description === description && pat.userId === userId,
        );
    }

    async countByUser(userId: number): Promise<number> {
        return this.pats.filter((p) => p.userId === userId).length;
    }

    async get(key: number): Promise<PatSchema> {
        const pat = this.pats.find((p) => p.id === key);
        if (!pat) {
            throw new NotFoundError('No PAT found.');
        }
        const { selector: _selector, secure: _secure, ...publicPat } = pat;
        return publicPat;
    }

    async getAll(): Promise<PatSchema[]> {
        return this.pats.map(
            ({ selector: _selector, secure: _secure, ...pat }) => pat,
        );
    }

    async getAllByUser(userId: number): Promise<PatSchema[]> {
        return this.pats
            .filter((p) => p.userId === userId)
            .map(({ selector: _selector, secure: _secure, ...pat }) => pat);
    }
}
