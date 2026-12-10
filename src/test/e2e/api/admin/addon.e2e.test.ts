import dbInit, { type ITestDb } from '../../helpers/database-init.js';
import {
    type IUnleashTest,
    setupAppWithCustomConfig,
} from '../../helpers/test-helper.js';
import getLogger from '../../../fixtures/no-logger.js';
import Addon from '../../../../lib/addons/addon.js';
const MASKED_VALUE = '*****';

let app: IUnleashTest;
let db: ITestDb;

beforeAll(async () => {
    db = await dbInit('addon_api_serial', getLogger);
    app = await setupAppWithCustomConfig(db.stores, {
        experimental: {
            flags: {
                strictSchemaValidation: true,
            },
        },
        allowPrivateUrlInIntegration: true,
    });
});

afterAll(async () => {
    await app.destroy();
    await db.destroy();
});

test('gets all addons', async () => {
    await app.request
        .get('/api/admin/addons')
        .expect('Content-Type', /json/)
        .expect(200)
        .expect((res) => {
            expect(res.body.addons.length).toBe(0);
            expect(res.body.providers.length).toBe(7);
            expect(res.body.providers[0].name).toBe('webhook');
        });
});

test('should not be able to create invalid addon', async () => {
    expect.assertions(0);
    return app.request
        .post('/api/admin/addons')
        .send({ invalid: 'field' })
        .expect(400);
});

test('should create addon configuration', async () => {
    expect.assertions(0);

    const config = {
        provider: 'webhook',
        enabled: true,
        parameters: {
            url: 'http://localhost:4242/webhook',
            bodyTemplate: "{'name': '{{event.data.name}}' }",
        },
        events: ['feature-updated', 'feature-created'],
    };

    return app.request.post('/api/admin/addons').send(config).expect(201);
});

test('should delete addon configuration', async () => {
    expect.assertions(0);

    const config = {
        provider: 'webhook',
        enabled: true,
        parameters: {
            url: 'http://localhost:4242/webhook',
            bodyTemplate: "{'name': '{{event.data.name}}' }",
        },
        events: ['feature-updated', 'feature-created'],
    };

    const res = await app.request
        .post('/api/admin/addons')
        .send(config)
        .expect(201);

    const { id } = res.body;
    await app.request.delete(`/api/admin/addons/${id}`).expect(200);
});

test('should update addon configuration', async () => {
    expect.assertions(4);

    const config = {
        provider: 'webhook',
        enabled: true,
        parameters: {
            url: 'http://localhost:4242/webhook',
            contentType: 'text/plain',
            authorization: 'some-credential',
            bodyTemplate: "{'name': '{{event.data.name}}' }",
        },
        events: ['feature-updated', 'feature-created'],
    };

    const res = await app.request
        .post('/api/admin/addons')
        .send(config)
        .expect(201);

    const { id } = res.body;

    const updatedConfig = {
        ...config,
        parameters: {
            url: 'http://example.com',
            authorization: 'some-credential',
            bodyTemplate: "{'name': '{{event.data.name}}' }",
            notDefinedByProvider: 'value',
        },
    };

    await app.request
        .put(`/api/admin/addons/${id}`)
        .send(updatedConfig)
        .expect(200);

    const [event] = await db.stores.eventStore.getAll({
        type: 'addon-config-updated',
    });
    expect(event.data.changedParameters).toEqual(['url', 'contentType']);

    await app.request
        .put(`/api/admin/addons/${id}`)
        .send(updatedConfig)
        .expect(200);

    const [latestEvent] = await db.stores.eventStore.getAll({
        type: 'addon-config-updated',
    });
    expect(latestEvent.id).toBe(event.id);

    return app.request
        .get(`/api/admin/addons/${id}`)
        .send(config)
        .expect(200)
        .expect((r) => {
            expect(r.body.parameters.url).toBe(MASKED_VALUE);
            expect(r.body.parameters.bodyTemplate).toBe(
                updatedConfig.parameters.bodyTemplate,
            );
        });
});

test('should not update with invalid addon configuration', async () => {
    expect.assertions(0);

    const config = {
        enabled: true,
        parameters: {
            url: 'http://localhost:4242/webhook',
            bodyTemplate: "{'name': '{{event.data.name}}' }",
        },
        events: ['feature-updated', 'feature-created'],
    };

    await app.request.put('/api/admin/addons/1').send(config).expect(400);
});

test('should not update unknown addon configuration', async () => {
    expect.assertions(0);

    const config = {
        provider: 'webhook',
        enabled: true,
        parameters: {
            url: 'http://localhost:4242/webhook',
            bodyTemplate: "{'name': '{{event.data.name}}' }",
        },
        events: ['feature-updated', 'feature-created'],
    };

    await app.request.put('/api/admin/addons/123123').send(config).expect(404);
});

test('should get addon configuration', async () => {
    expect.assertions(3);

    const config = {
        provider: 'webhook',
        enabled: true,
        parameters: {
            url: 'http://localhost:4242/webhook',
            bodyTemplate: "{'name': '{{event.data.name}}' }",
        },
        events: ['feature-updated', 'feature-created'],
    };

    const res = await app.request
        .post('/api/admin/addons')
        .send(config)
        .expect(201);

    const { id } = res.body;

    await app.request
        .get(`/api/admin/addons/${id}`)
        .expect(200)
        .expect((r) => {
            expect(r.body.provider).toBe(config.provider);
            expect(r.body.parameters.bodyTemplate).toBe(
                config.parameters.bodyTemplate,
            );
            expect(r.body.parameters.url).toBe(MASKED_VALUE);
        });
});

test('should not get unknown addon configuration', async () => {
    expect.assertions(0);

    await app.request.get('/api/admin/addons/445').expect(404);
});

test('should not delete unknown addon configuration', async () => {
    expect.assertions(0);

    return app.request.delete('/api/admin/addons/21231').expect(404);
});

test("should return 400 if it doesn't recognize the provider", async () => {
    const payload = {
        provider: 'htni',
        enabled: true,
        parameters: {},
        events: [],
    };

    return app.request.post('/api/admin/addons').send(payload).expect(400);
});

test('updating an addon returns the new addon configuration', async () => {
    const config = {
        provider: 'webhook',
        enabled: true,
        parameters: {
            url: 'http://localhost:4242/webhook',
        },
        events: [],
    };
    const { body } = await app.request.post('/api/admin/addons').send(config);

    const updatedConfig = {
        ...config,
        enabled: false,
        parameters: { url: 'http://new-url:4343' },
    };

    return app.request
        .put(`/api/admin/addons/${body.id}`)
        .send(updatedConfig)
        .expect((res) => {
            expect(res.body).toMatchObject({
                ...updatedConfig,
                parameters: { url: MASKED_VALUE },
            });
        });
});

test('rejects events the provider does not offer', async () => {
    const config = {
        provider: 'webhook',
        enabled: true,
        parameters: { url: 'http://localhost:4242/webhook' },
        events: ['feature-created', 'user-created'],
    };
    const rejection = 'does not support these events: "user-created".';

    const created = await app.request
        .post('/api/admin/addons')
        .send(config)
        .expect(400);
    expect(created.body.message).toContain(rejection);

    const { id } = await db.stores.addonStore.insert(config);

    const unchanged = await app.request
        .put(`/api/admin/addons/${id}`)
        .send(config)
        .expect(400);
    expect(unchanged.body.message).toContain(rejection);

    await app.request
        .put(`/api/admin/addons/${id}`)
        .send({ ...config, events: ['feature-created'] })
        .expect(200);
});

describe('array and objectarray parameters', () => {
    class ArrayAddon extends Addon {
        async handleEvent(): Promise<void> {}
    }

    const param = (name: string, type: string, required = false) => ({
        name,
        displayName: name,
        type,
        required,
        sensitive: false,
    });

    beforeAll(() => {
        app.services.addonService.registerProvider(
            new ArrayAddon(
                {
                    name: 'array-addon',
                    displayName: 'ARRAY addon',
                    description: '',
                    documentationUrl: 'https://www.example.com',
                    events: ['feature-created'],
                    parameters: [
                        param('text', 'text'),
                        param('arritems', 'array'),
                        param('objarritems', 'objectarray'),
                        param('requireditems', 'array', true),
                    ],
                },
                {
                    ...app.config,
                    unleashUrl: app.config.server.unleashUrl,
                    integrationEventsService:
                        app.services.integrationEventsService,
                },
            ),
        );
    });

    afterAll(() => {
        delete app.services.addonService.addonProviders['array-addon']; // Prevent this addon from being present in other tests
    });

    const config = (parameters: object) => ({
        provider: 'array-addon',
        enabled: true,
        parameters: { requireditems: ['item'], ...parameters },
        events: ['feature-created'],
    });

    test('rejects a required array that is missing', async () => {
        await app.request
            .post('/api/admin/addons')
            .send(config({ requireditems: undefined }))
            .expect(400);
    });

    test('a complex object array is stored and returned as is', async () => {
        const objarritems = [
            { thing: 'one thing', project: 'project1' },
            { thing: 'other thing', project: 'project2' },
        ];

        const { body } = await app.request
            .post('/api/admin/addons')
            .send(config({ objarritems }))
            .expect(201);

        await app.request
            .get(`/api/admin/addons/${body.id}`)
            .expect(200)
            .expect((res) => {
                expect(res.body.parameters.objarritems).toStrictEqual(
                    objarritems,
                );
            });
    });

    test('a string array is stored and returned as is', async () => {
        const arritems = ['thing1', 'thing2'];

        const { body } = await app.request
            .post('/api/admin/addons')
            .send(config({ arritems }))
            .expect(201);

        await app.request
            .get(`/api/admin/addons/${body.id}`)
            .expect(200)
            .expect((res) => {
                expect(res.body.parameters.arritems).toStrictEqual(arritems);
            });
    });
});

describe('key-value pair parameters', () => {
    class KvpAddon extends Addon {
        async handleEvent(): Promise<void> {}
    }

    const param = (name: string, type: string, required = false) => ({
        name,
        displayName: name,
        type,
        required,
        sensitive: false,
    });

    beforeAll(() => {
        app.services.addonService.registerProvider(
            new KvpAddon(
                {
                    name: 'kvp-addon',
                    displayName: 'KVP addon',
                    description: '',
                    documentationUrl: 'https://www.example.com',
                    events: ['feature-created'],
                    parameters: [
                        param('text', 'text'),
                        param('kvps', 'keyvaluepairs'),
                        param('requiredkvps', 'keyvaluepairs', true),
                    ],
                },
                {
                    ...app.config,
                    unleashUrl: app.config.server.unleashUrl,
                    integrationEventsService:
                        app.services.integrationEventsService,
                },
            ),
        );
    });

    afterAll(() => {
        delete app.services.addonService.addonProviders['kvp-addon']; // Prevent this addon from being present in other tests
    });

    const config = (parameters: object) => ({
        provider: 'kvp-addon',
        enabled: true,
        parameters: { requiredkvps: { a: 'b' }, ...parameters },
        events: ['feature-created'],
    });

    test('rejects required key-value pairs that are missing', async () => {
        await app.request
            .post('/api/admin/addons')
            .send(config({ requiredkvps: undefined }))
            .expect(400);
    });

    test('an object of string values is stored and returned as is', async () => {
        const kvps = { assignment_group: 'platform', category: '' };

        const { body } = await app.request
            .post('/api/admin/addons')
            .send(config({ kvps }))
            .expect(201);

        await app.request
            .get(`/api/admin/addons/${body.id}`)
            .expect(200)
            .expect((res) => {
                expect(res.body.parameters.kvps).toStrictEqual(kvps);
            });
    });

    test('an object of key-value pairs can be updated', async () => {
        const { body } = await app.request
            .post('/api/admin/addons')
            .send(config({ kvps: { a: 'b' } }))
            .expect(201);

        await app.request
            .put(`/api/admin/addons/${body.id}`)
            .send(config({ kvps: { c: 'd' } }))
            .expect(200)
            .expect((res) => {
                expect(res.body.parameters.kvps).toStrictEqual({ c: 'd' });
            });
    });

    test.each([
        ['nested objects', { a: { b: 'c' } }],
        ['numbers', { a: 1 }],
        ['arrays', { a: ['b'] }],
        ['null object', null],
        ['null values', { a: null }],
    ])('rejects key-value pairs containing %s', async (_, kvps) => {
        await app.request
            .post('/api/admin/addons')
            .send(config({ kvps }))
            .expect(400);
    });

    test('trims whitespace around keys', async () => {
        const { body } = await app.request
            .post('/api/admin/addons')
            .send(config({ kvps: { ' a  ': ' b ' } }))
            .expect(201);

        expect(body.parameters.kvps).toStrictEqual({ a: ' b ' });
    });

    test('does not store empty or whitespace-only keys', async () => {
        const { body } = await app.request
            .post('/api/admin/addons')
            .send(config({ kvps: { '  ': 'a', b: 'c', '': 'd' } }))
            .expect(201);

        expect(body.parameters.kvps).toStrictEqual({ b: 'c' });
    });

    test('stores an empty object as is', async () => {
        const { body } = await app.request
            .post('/api/admin/addons')
            .send(config({ kvps: {} }))
            .expect(201);

        expect(body.parameters.kvps).toStrictEqual({});
    });

    test('rejects keys that collide once trimmed', async () => {
        await app.request
            .post('/api/admin/addons')
            .send(config({ kvps: { a: 'b', ' a ': 'c' } }))
            .expect(400);
    });

    test('rejects key-value pairs for parameters of other types', async () => {
        await app.request
            .post('/api/admin/addons')
            .send(config({ text: { a: 'b' } }))
            .expect(400);
    });

    test('rejects key-value pairs for parameters of other types on update', async () => {
        const { body } = await app.request
            .post('/api/admin/addons')
            .send(config({ text: 'a' }))
            .expect(201);

        await app.request
            .put(`/api/admin/addons/${body.id}`)
            .send(config({ text: { a: 'b' } }))
            .expect(400);
    });

    test('rejects key-value pairs for parameters the provider does not define', async () => {
        await app.request
            .post('/api/admin/addons')
            .send(config({ undefinedParam: { a: 'b' } }))
            .expect(400);
    });

    test('rejects non-object values for key-value pair parameters', async () => {
        await app.request
            .post('/api/admin/addons')
            .send(config({ kvps: 'a=b' }))
            .expect(400);
    });
});

describe('providers that fix their events and environments', () => {
    class FixedAddon extends Addon {
        async handleEvent(): Promise<void> {}
    }

    const fixedEvents = ['feature-created', 'feature-updated'];

    beforeAll(() => {
        app.services.addonService.registerProvider(
            new FixedAddon(
                {
                    name: 'fixed-addon',
                    displayName: 'Fixed addon',
                    description: '',
                    documentationUrl: 'https://www.example.com',
                    fixedEvents: true,
                    environmentIndependent: true,
                    events: fixedEvents,
                    parameters: [],
                },
                {
                    ...app.config,
                    unleashUrl: app.config.server.unleashUrl,
                    integrationEventsService:
                        app.services.integrationEventsService,
                },
            ),
        );
    });

    afterAll(() => {
        delete app.services.addonService.addonProviders['fixed-addon']; // Prevent this addon from being present in other tests
    });

    test.each([
        ['/api/admin/addons', ['feature-archived']],
        ['/api/admin/addons', ['feature-updated']],
        ['/api/admin/addons', ['feature-updated', 'feature-updated']],
        [
            '/api/admin/addons',
            ['feature-created', 'feature-updated', 'feature-updated'],
        ],
        ['/api/admin/projects/default/addons', []],
        ['/api/admin/projects/default/addons', ['feature-updated', 'x']],
    ])('%s saves the provider events instead of %j', async (path, events) => {
        const config = {
            provider: 'fixed-addon',
            enabled: true,
            parameters: {},
            events,
            environments: ['production'],
        };
        const fixed = { events: fixedEvents, environments: [] };

        const { body: created } = await app.request
            .post(path)
            .send(config)
            .expect(201);
        expect(created).toMatchObject(fixed);

        const { body: updated } = await app.request
            .put(`${path}/${created.id}`)
            .send(config)
            .expect(200);
        expect(updated).toMatchObject(fixed);
    });
});

describe('missing descriptions', () => {
    const addonWithoutDescription = {
        provider: 'webhook',
        enabled: true,
        parameters: {
            url: 'http://localhost:4242/webhook',
        },
        events: ['feature-created', 'feature-updated'],
    };

    it('creating an addon without a description, sets the description to `null`', async () => {
        const { body } = await app.request
            .post('/api/admin/addons')
            .send(addonWithoutDescription)
            .expect((res) => {
                expect(res.body.description).toBeNull();
            });

        return app.request
            .get(`/api/admin/addons/${body.id}`)
            .expect((getResponse) => {
                expect(getResponse.body.description).toBeNull();
            });
    });

    it('updating an addon without touching `description` keeps the original value', async () => {
        const { body } = await app.request
            .post('/api/admin/addons')
            .send(addonWithoutDescription);

        const newUrl = 'http://localhost:4242/newUrl';
        return app.request
            .put(`/api/admin/addons/${body.id}`)
            .send({ ...addonWithoutDescription, parameters: { url: newUrl } })
            .expect((res) => {
                expect(res.body.description).toBeNull();
            });
    });

    test.each([
        '',
        null,
    ])('sending a description value of "%s", sets a `null` sets the description to an empty string', async (description) => {
        const { body } = await app.request
            .post('/api/admin/addons')
            .send(addonWithoutDescription);

        await app.request
            .put(`/api/admin/addons/${body.id}`)
            .send({
                ...addonWithoutDescription,
                description,
            })
            .expect((res) => {
                expect(res.body.description).toStrictEqual('');
            });
    });
});

test('should filter addons by project', async () => {
    const config = (projects: string[]) => ({
        provider: 'webhook',
        enabled: true,
        parameters: {
            url: 'http://localhost:4242/webhook',
            bodyTemplate: "{'name': '{{event.data.name}}' }",
        },
        events: ['feature-updated', 'feature-created'],
        projects,
    });

    const { body: scoped } = await app.request
        .post('/api/admin/addons')
        .send(config(['addon-filter-project']))
        .expect(201);

    await app.request
        .post('/api/admin/addons')
        .send(config(['addon-filter-project', 'another-project']))
        .expect(201);

    await app.request.post('/api/admin/addons').send(config([])).expect(201);

    await app.request
        .get('/api/admin/addons?project=addon-filter-project')
        .expect('Content-Type', /json/)
        .expect(200)
        .expect((res) => {
            expect(res.body.addons.length).toBe(1);
            expect(res.body.addons[0].id).toBe(scoped.id);
        });
});
