import type { OpenAPIV3 } from 'openapi-types';
import express from 'express';
import supertest from 'supertest';
import type { StabilityRelease } from '../openapi/util/api-operation.js';
import { OpenApiService } from './openapi-service.js';
import { createTestConfig } from '../../test/config/test-config.js';

const okResponse = { '200': { description: 'ok' } };
type OperationWithStability = OpenAPIV3.OperationObject & {
    'x-stability-level'?: string;
};

const buildDocument = (): OpenAPIV3.Document => ({
    openapi: '3.0.0',
    info: { title: 'Test API', version: '7.4.0' },
    paths: {
        '/alpha-only': {
            get: {
                responses: okResponse,
                'x-stability-level': 'alpha',
            } as OperationWithStability,
        },
        '/mixed': {
            get: {
                responses: okResponse,
                'x-stability-level': 'alpha',
            } as OperationWithStability,
            post: {
                responses: okResponse,
                'x-stability-level': 'beta',
            } as OperationWithStability,
        },
        '/stable': {
            put: {
                responses: okResponse,
            },
        },
    },
});

test('removeAlphaOperations removes alpha operations and empty paths', () => {
    const openApiService = new OpenApiService(createTestConfig());
    const removeAlphaOperations = (
        openApiService as unknown as {
            removeAlphaOperations: (
                doc: OpenAPIV3.Document,
            ) => OpenAPIV3.Document;
        }
    ).removeAlphaOperations.bind(openApiService);

    const doc = buildDocument();
    const filtered = removeAlphaOperations(doc);

    expect(filtered.paths?.['/alpha-only']).toBeUndefined();
    expect(filtered.paths?.['/mixed']?.get).toBeUndefined();
    expect(filtered.paths?.['/mixed']?.post).toBeDefined();
    expect(filtered.paths?.['/stable']).toBeDefined();
});

describe('the body a route handler receives', () => {
    const declaredBody: OpenAPIV3.RequestBodyObject = {
        required: true,
        content: { 'application/json': { schema: { type: 'object' } } },
    };

    const setup = ({
        requestBody,
        release = { stable: '4.0.0' },
        stripBodiesFromBodylessRequests = true,
    }: {
        requestBody?: OpenAPIV3.RequestBodyObject;
        release?: StabilityRelease;
        stripBodiesFromBodylessRequests?: boolean;
    } = {}) => {
        const openApiService = new OpenApiService(
            createTestConfig({
                experimental: { flags: { stripBodiesFromBodylessRequests } },
            }),
        );
        const app = express();
        app.use(express.json());
        app.post(
            '/echo',
            openApiService.validPath({
                tags: ['Operational'],
                operationId: 'echo',
                release,
                requestBody,
                responses: okResponse,
            }),
            (req, res) => {
                res.json(req.body);
            },
        );
        openApiService.useDocs(app);
        return supertest(app);
    };

    it.each([
        { beta: '4.0.0' },
        { stable: '4.0.0' },
    ] as const)('is empty on a %o route that declares no request body', async (release) => {
        const request = setup({ release });

        const { body } = await request
            .post('/echo')
            .send({ projectId: 'a' })
            .expect(200);

        expect(body).toEqual({});
    });

    it('is what was sent when the route declares a request body', async () => {
        const request = setup({ requestBody: declaredBody });

        const { body } = await request
            .post('/echo')
            .send({ projectId: 'a' })
            .expect(200);

        expect(body).toEqual({ projectId: 'a' });
    });

    it('is what was sent on an alpha route that declares no request body', async () => {
        const request = setup({ release: { alpha: true } });

        const { body } = await request
            .post('/echo')
            .send({ projectId: 'a' })
            .expect(200);

        expect(body).toEqual({ projectId: 'a' });
    });

    it('is what was sent while stripping is switched off', async () => {
        const request = setup({ stripBodiesFromBodylessRequests: false });

        const { body } = await request
            .post('/echo')
            .send({ projectId: 'a' })
            .expect(200);

        expect(body).toEqual({ projectId: 'a' });
    });

    it('does not keep the route out of the published schema', async () => {
        const request = setup();

        const { body } = await request.get('/docs/openapi.json').expect(200);

        expect(body.paths['/echo'].post).toMatchObject({ operationId: 'echo' });
    });
});
