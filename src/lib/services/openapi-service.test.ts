import express from 'express';
import supertest from 'supertest';
import type { OpenAPIV3 } from 'openapi-types';
import type {
    ApiOperation,
    StabilityRelease,
} from '../openapi/util/api-operation.js';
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

const past = '1.0.0';
const future = '9999.0.0';

const appWithEndpoint = (release: ApiOperation['release']) => {
    const openApiService = new OpenApiService(createTestConfig());
    const app = express();
    app.get(
        '/endpoint',
        openApiService.validPath({
            tags: ['Segments'],
            operationId: 'getEndpoint',
            description: 'Gets the endpoint.',
            release,
            responses: okResponse,
        }),
        (_req, res) => {
            res.json({ served: true });
        },
    );
    openApiService.useDocs(app);
    return supertest(app);
};

const documentedOperation = async (request: ReturnType<typeof supertest>) => {
    const { body } = await request.get('/docs/openapi.json').expect(200);
    return body.paths['/endpoint']?.get;
};

test('a removed endpoint disappears from the API and its OpenAPI document', async () => {
    const request = appWithEndpoint({
        stable: past,
        deprecated: past,
        removed: past,
    });

    await request.get('/endpoint').expect(404);
    expect(await documentedOperation(request)).toBeUndefined();
});

test('a deprecated endpoint announces its removal version and replacement in its documentation', async () => {
    const request = appWithEndpoint({
        stable: past,
        deprecated: past,
        removed: future,
        replacedBy: '/other-endpoint',
    });

    await request.get('/endpoint').expect(200, { served: true });
    expect(await documentedOperation(request)).toMatchObject({
        deprecated: true,
        description: `**Deprecated** since Unleash ${past}. Scheduled for removal in Unleash ${future}. Replaced by /other-endpoint.\n\nGets the endpoint.`,
    });
});

test('an endpoint is not marked deprecated before its deprecation version', async () => {
    const request = appWithEndpoint({
        stable: past,
        deprecated: future,
        removed: future,
    });

    await request.get('/endpoint').expect(200, { served: true });
    const operation = await documentedOperation(request);
    expect(operation.deprecated).toBeUndefined();
    expect(operation.description).toBe('Gets the endpoint.');
});

test('a removal version cannot be declared without a deprecation version', () => {
    // @ts-expect-error
    const release: ApiOperation['release'] = { stable: past, removed: future };

    expect(release).toBeDefined();
});
