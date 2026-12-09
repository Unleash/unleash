import type { RequestHandler } from 'express';
import Controller from './controller.js';
import { auditAccessMiddleware } from '../middleware/audit-middleware.js';
import { createTestConfig } from '../../test/config/test-config.js';
import { ADMIN, NONE, UPDATE_FEATURE } from '../types/permissions.js';
import type {
    IApiUser,
    IAuditedRouteRequest,
    IAuditUser,
    IRouteRequest,
    IUser,
} from '../types/index.js';

// tsc does the checking: the build fails if an expectTypeOf below stops holding.
describe('route() request type', () => {
    const config = createTestConfig();
    const controller = new Controller(config);
    const audit = auditAccessMiddleware(config);
    const plain: RequestHandler = (_req, _res, next) => next();

    it('a checked route with the audit middleware provides the user and audit', () => {
        controller.route({
            method: 'post',
            path: '/',
            permission: [ADMIN, UPDATE_FEATURE],
            middleware: [plain, audit],
            handler: (req) => {
                expectTypeOf(req.user).toEqualTypeOf<IUser | IApiUser>();
                expectTypeOf(req.audit).toEqualTypeOf<IAuditUser>();
                expectTypeOf(req).toExtend<IAuditedRouteRequest>();
            },
        });
    });

    it('a checked route without the audit middleware does not provide audit', () => {
        controller.route({
            method: 'post',
            path: '/',
            permission: ADMIN,
            middleware: [plain],
            handler: (req) => {
                expectTypeOf(req).toExtend<IRouteRequest>();
                expectTypeOf(req).not.toHaveProperty('audit');
            },
        });
        const auditEnabled = true as boolean;
        controller.route({
            method: 'post',
            path: '/',
            permission: ADMIN,
            middleware: auditEnabled ? [audit] : [],
            handler: (req) => {
                expectTypeOf(req).not.toHaveProperty('audit');
            },
        });
    });

    it('an untyped middleware is not taken for the audit middleware', () => {
        const untyped: any = plain;
        controller.route({
            method: 'post',
            path: '/',
            permission: ADMIN,
            middleware: [untyped],
            handler: (req) => {
                expectTypeOf(req).not.toHaveProperty('audit');
            },
        });
    });

    it('a NONE route provides neither the user nor audit, even with the audit middleware', () => {
        controller.route({
            method: 'post',
            path: '/',
            permission: NONE,
            middleware: [audit],
            handler: (req) => {
                expectTypeOf(req).not.toHaveProperty('user');
                expectTypeOf(req).not.toHaveProperty('audit');
            },
        });
    });

    it('a route whose permission may be NONE does not provide the user', () => {
        const permissionKnownAtRuntime: string = ADMIN;
        controller.route({
            method: 'get',
            path: '/',
            permission: permissionKnownAtRuntime,
            handler: (req) => {
                expectTypeOf(req).not.toHaveProperty('user');
            },
        });
        controller.route({
            method: 'get',
            path: '/',
            permission: permissionKnownAtRuntime === ADMIN ? NONE : ADMIN,
            handler: (req) => {
                expectTypeOf(req).not.toHaveProperty('user');
            },
        });
    });
});
