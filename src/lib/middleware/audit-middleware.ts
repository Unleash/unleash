import type { IAuditUser, IUnleashConfig } from '../types/index.js';
import type { IApiRequest, IAuthRequest } from '../routes/unleash-types.js';
import {
    extractUserId,
    extractUsername,
    extractClientIp,
    extractUserAgentFromHeaders,
} from '../util/extract-user.js';
import { sanitizeUserAgent } from '../util/sanitize-user-agent.js';
import type { RequestHandler } from 'express';

// Type-only marker: route() can't tell middleware apart by identity, so this is how it knows req.audit gets set.
declare const addsAudit: unique symbol;

export type AuditMiddleware = RequestHandler & { readonly [addsAudit]: true };

export const extractAuditInfo = (
    req: IAuthRequest | IApiRequest,
    {
        captureUserAgent,
        captureAccountToken,
    }: { captureUserAgent: boolean; captureAccountToken: boolean },
): IAuditUser => ({
    id: extractUserId(req),
    username: extractUsername(req),
    ip: extractClientIp(req),
    userAgent: captureUserAgent
        ? sanitizeUserAgent(extractUserAgentFromHeaders(req))
        : undefined,
    accountToken:
        captureAccountToken && 'accountToken' in req.user
            ? req.user.accountToken
            : undefined,
});

export const auditAccessMiddleware = ({
    getLogger,
    flagResolver,
}: Pick<IUnleashConfig, 'getLogger' | 'flagResolver'>): AuditMiddleware => {
    const logger = getLogger('/middleware/audit-middleware.ts');
    const middleware = (req: IAuthRequest | IApiRequest, _res, next) => {
        if (!req.user) {
            logger.info('Could not find user');
        } else {
            try {
                /**
                 * Most GET/HEAD reqs create NONE audit-event today - so reading the
                 * header for them would only ever be dead work
                 */
                const mayCreateAuditEvent =
                    req.method !== 'GET' && req.method !== 'HEAD';

                req.audit = extractAuditInfo(req, {
                    captureUserAgent:
                        mayCreateAuditEvent &&
                        flagResolver.isEnabled('auditEventUserAgent'),
                    captureAccountToken:
                        mayCreateAuditEvent &&
                        flagResolver.isEnabled('accountTokenType'),
                });
            } catch (_e) {
                logger.warn('Could not find audit info in request');
            }
        }
        next();
    };
    return middleware as AuditMiddleware;
};
