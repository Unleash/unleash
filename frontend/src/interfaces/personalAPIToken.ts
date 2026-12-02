import type { PatSchemaType } from 'openapi';

export interface IPersonalAPIToken {
    id: string;
    description: string;
    expiresAt: string;
    expiryWarning?: 'expires-soon' | 'expired';
    createdAt: string;
    seenAt: string;
    type: PatSchemaType;
}

export interface INewPersonalAPIToken extends IPersonalAPIToken {
    secret: string;
}
