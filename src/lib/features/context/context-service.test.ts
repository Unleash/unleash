import { createTestConfig } from '../../../test/config/test-config.js';
import { TEST_AUDIT_USER } from '../../types/index.js';
import { BadDataError, NotFoundError } from '../../error/index.js';
import { createFakeContextService } from './createContextService.js';
import {
    CONTEXT_FIELD_CREATED,
    CONTEXT_FIELD_DELETED,
    CONTEXT_FIELD_UPDATED,
} from '../../events/index.js';

const { contextService } = createFakeContextService(createTestConfig());

test('a context field cannot be mutated through a project that does not own it', async () => {
    await contextService.createContextField(
        { name: 'ownedField', project: 'owner-project' },
        TEST_AUDIT_USER,
    );
    const otherProject = 'other-project';

    await expect(
        contextService.updateContextField(
            { name: 'ownedField', description: 'hijacked' },
            TEST_AUDIT_USER,
            otherProject,
        ),
    ).rejects.toThrow(NotFoundError);
    await expect(
        contextService.updateLegalValue(
            { name: 'ownedField', legalValue: { value: 'hijacked' } },
            TEST_AUDIT_USER,
            otherProject,
        ),
    ).rejects.toThrow(NotFoundError);
    await expect(
        contextService.deleteLegalValue(
            { name: 'ownedField', legalValue: 'hijacked' },
            TEST_AUDIT_USER,
            otherProject,
        ),
    ).rejects.toThrow(NotFoundError);
    await expect(
        contextService.deleteContextField(
            'ownedField',
            TEST_AUDIT_USER,
            otherProject,
        ),
    ).rejects.toThrow(NotFoundError);
});

test('deleting a context field that does not exist reports not found and records no deletion event', async () => {
    const { contextService, eventService } = createFakeContextService(
        createTestConfig(),
    );

    await expect(
        contextService.deleteContextField('nonExistent', TEST_AUDIT_USER),
    ).rejects.toThrow(NotFoundError);

    const { events } = await eventService.getEvents();
    expect(events).toEqual([]);
});

test('a project can only mutate its own context fields, not global ones', async () => {
    await contextService.createContextField(
        { name: 'globalField' },
        TEST_AUDIT_USER,
    );

    await expect(
        contextService.updateContextField(
            { name: 'globalField', description: 'hijacked' },
            TEST_AUDIT_USER,
            'any-project',
        ),
    ).rejects.toThrow(NotFoundError);
});

test('context field events carry the project that owns the field', async () => {
    const { contextService, eventService } = createFakeContextService(
        createTestConfig(),
    );
    const project = 'owner-project';

    await contextService.createContextField(
        { name: 'projectField', project },
        TEST_AUDIT_USER,
    );
    await contextService.updateContextField(
        { name: 'projectField', description: 'changed' },
        TEST_AUDIT_USER,
        project,
    );
    await contextService.updateLegalValue(
        { name: 'projectField', legalValue: { value: 'a' } },
        TEST_AUDIT_USER,
        project,
    );
    await contextService.deleteLegalValue(
        { name: 'projectField', legalValue: 'a' },
        TEST_AUDIT_USER,
        project,
    );
    await contextService.deleteContextField(
        'projectField',
        TEST_AUDIT_USER,
        project,
    );

    const { events } = await eventService.getEvents();
    expect(events).toMatchObject([
        { type: CONTEXT_FIELD_CREATED, project },
        { type: CONTEXT_FIELD_UPDATED, project },
        { type: CONTEXT_FIELD_UPDATED, project },
        { type: CONTEXT_FIELD_UPDATED, project },
        { type: CONTEXT_FIELD_DELETED, project },
    ]);
});

test('a context field cannot be moved to another project', async () => {
    const { contextService } = createFakeContextService(createTestConfig());
    await contextService.createContextField(
        { name: 'projectField', project: 'owner-project' },
        TEST_AUDIT_USER,
    );
    await contextService.createContextField(
        { name: 'globalField' },
        TEST_AUDIT_USER,
    );

    await expect(
        contextService.updateContextField(
            { name: 'projectField', project: 'other-project' },
            TEST_AUDIT_USER,
            'owner-project',
        ),
    ).rejects.toThrow(BadDataError);
    await expect(
        contextService.updateContextField(
            { name: 'globalField', project: 'other-project' },
            TEST_AUDIT_USER,
        ),
    ).rejects.toThrow(BadDataError);

    await contextService.updateContextField(
        { name: 'projectField', project: 'owner-project', description: 'same' },
        TEST_AUDIT_USER,
        'owner-project',
    );
    expect(await contextService.getContextField('projectField')).toMatchObject({
        project: 'owner-project',
        description: 'same',
    });
});
