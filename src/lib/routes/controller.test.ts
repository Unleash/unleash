import express, { type RequestHandler } from 'express';
import supertest from 'supertest';
import Controller from './controller.js';
import { auditAccessMiddleware } from '../middleware/audit-middleware.js';
import { createTestConfig } from '../../test/config/test-config.js';
import { OpenApiService } from '../services/openapi-service.js';
import { createRequestSchema } from '../openapi/util/create-request-schema.js';
import { emptyResponse } from '../openapi/util/standard-responses.js';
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

class NameController extends Controller {
    constructor(
        config: ReturnType<typeof createTestConfig>,
        openApiService: OpenApiService,
    ) {
        super(config);
        this.route({
            method: 'post',
            path: '/names',
            permission: ADMIN,
            handler: (_req, res) => {
                res.status(200).end();
            },
            middleware: [
                openApiService.validPath({
                    tags: ['Operational'],
                    operationId: 'createName',
                    release: { alpha: true },
                    requestBody: createRequestSchema('nameSchema'),
                    responses: { 200: emptyResponse },
                }),
            ],
        });
    }
}

const requestAsUnauthorizedUser = () => {
    const config = createTestConfig();
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
        Object.assign(req, { checkRbac: async () => false });
        next();
    });
    app.use(new NameController(config, new OpenApiService(config)).router);
    return supertest(app);
};

describe('a user without the permission', () => {
    it('is told an invalid body is a bad request', async () => {
        const request = requestAsUnauthorizedUser();

        const { status } = await request.post('/names').send({});

        expect(status).toBe(400);
    });

    it('is denied a valid request', async () => {
        const request = requestAsUnauthorizedUser();

        const { status } = await request.post('/names').send({ name: 'a' });

        expect(status).toBe(403);
    });
});
