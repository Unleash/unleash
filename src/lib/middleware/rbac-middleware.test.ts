import rbacMiddleware, { type PermissionChecker } from './rbac-middleware.js';
import User from '../types/user.js';
import BadDataError from '../error/bad-data-error.js';
import * as perms from '../types/permissions.js';
import type { IUnleashConfig } from '../types/option.js';
import { createTestConfig } from '../../test/config/test-config.js';
import ApiUser from '../types/api-user.js';
import type { IFeatureToggleStore } from '../features/feature-toggle/types/feature-toggle-store-type.js';
import FakeFeatureToggleStore from '../features/feature-toggle/fakes/fake-feature-toggle-store.js';
import { ApiTokenType } from '../types/model.js';
import { type ISegmentStore, SYSTEM_USER_ID } from '../types/index.js';
import FakeSegmentStore from '../../test/fixtures/fake-segment-store.js';

import { vi } from 'vitest';

let config: IUnleashConfig;
let featureToggleStore: IFeatureToggleStore;
let segmentStore: ISegmentStore;

const user = new User({ username: 'user', id: 1 });

beforeEach(() => {
    featureToggleStore = new FakeFeatureToggleStore();
    segmentStore = new FakeSegmentStore();
    config = createTestConfig();
});

test('should add checkRbac to request', () => {
    const accessService = {
        hasPermission: vi.fn(),
    } as PermissionChecker;

    const func = rbacMiddleware(
        config,
        { featureToggleStore, segmentStore },
        accessService,
    );

    const cb = vi.fn();

    const req = vi.fn();

    func(req, undefined, cb);

    // @ts-expect-error
    expect(req.checkRbac).toBeTruthy();
    // @ts-expect-error
    expect(typeof req.checkRbac).toBe('function');
});

test('should give api-user ADMIN permission', async () => {
    const accessService = {
        hasPermission: vi.fn(),
    } as PermissionChecker;

    const func = rbacMiddleware(
        config,
        { featureToggleStore, segmentStore },
        accessService,
    );

    const cb = vi.fn();
    const req: any = {
        user: new ApiUser({
            tokenName: 'api',
            permissions: [perms.ADMIN],
            project: '*',
            environment: '*',
            type: ApiTokenType.ADMIN,
            secret: 'a',
        }),
    };

    func(req, undefined, cb);

    const hasAccess = await req.checkRbac(perms.ADMIN);

    expect(hasAccess).toBe(true);
});

describe('ADMIN tokens should have user id -1337 when only passed through rbac-middleware', () => {
    /// Will be -42 (ADMIN_USER.id) when we have the api-token-middleware run first
    test('Should give ADMIN api-user userid -1337 (SYSTEM_USER_ID)', async () => {
        const accessService = {
            hasPermission: vi.fn(),
        } as PermissionChecker;

        const func = rbacMiddleware(
            config,
            { featureToggleStore, segmentStore },
            accessService,
        );

        const cb = vi.fn();
        const req: any = {
            user: new ApiUser({
                tokenName: 'api',
                permissions: [perms.ADMIN],
                project: '*',
                environment: '*',
                type: ApiTokenType.ADMIN,
                secret: 'a',
            }),
        };
        func(req, undefined, cb);
        const hasAccess = await req.checkRbac(perms.ADMIN);
        expect(req.user.id).toBe(SYSTEM_USER_ID);
        expect(hasAccess).toBe(true);
    });
    /// Will be -42 (ADMIN_USER.id) when we have the api-token-middleware run first
    test('Also when checking against permission NONE, userid should still be -1337', async () => {
        const accessService = {
            hasPermission: vi.fn(),
        } as PermissionChecker;

        const func = rbacMiddleware(
            config,
            { featureToggleStore, segmentStore },
            accessService,
        );

        const cb = vi.fn();
        const req: any = {
            user: new ApiUser({
                tokenName: 'api',
                permissions: [perms.ADMIN],
                project: '*',
                environment: '*',
                type: ApiTokenType.ADMIN,
                secret: 'a',
            }),
        };
        func(req, undefined, cb);
        const hasAccess = await req.checkRbac(perms.NONE);
        expect(req.user.id).toBe(SYSTEM_USER_ID);
        expect(hasAccess).toBe(true);
    });
});

test.each([
    ApiTokenType.BACKEND,
    ApiTokenType.CLIENT,
    ApiTokenType.FRONTEND,
])('should not give api-user ADMIN permission to token %s', async (tokenType) => {
    const accessService = {
        hasPermission: vi.fn(),
    } as PermissionChecker;

    const func = rbacMiddleware(
        config,
        { featureToggleStore, segmentStore },
        accessService,
    );

    const cb = vi.fn();
    const req: any = {
        user: new ApiUser({
            tokenName: `api_${tokenType}`,
            permissions: [perms.CLIENT],
            project: '*',
            environment: '*',
            type: tokenType,
            secret: 'a',
        }),
    };

    func(req, undefined, cb);

    const hasAccess = await req.checkRbac(perms.ADMIN);

    expect(hasAccess).toBe(false);
    expect(accessService.hasPermission).toHaveBeenCalledTimes(0);
});

test('should not allow user to miss userId', async () => {
    vi.spyOn(global.console, 'error').mockImplementation(() => vi.fn());
    const accessService = {
        hasPermission: vi.fn(),
    } as PermissionChecker;

    const func = rbacMiddleware(
        config,
        { featureToggleStore, segmentStore },
        accessService,
    );

    const cb = vi.fn();
    const req: any = {
        user: {
            username: 'user',
        },
    };

    func(req, undefined, cb);

    const hasAccess = await req.checkRbac(perms.ADMIN);

    expect(hasAccess).toBe(false);
});

test('should return false for missing user', async () => {
    vi.spyOn(global.console, 'error').mockImplementation(() => vi.fn());
    const accessService = {
        hasPermission: vi.fn(),
    } as PermissionChecker;

    const func = rbacMiddleware(
        config,
        { featureToggleStore, segmentStore },
        accessService,
    );

    const cb = vi.fn();
    const req: any = {};

    func(req, undefined, cb);

    const hasAccess = await req.checkRbac(perms.ADMIN);

    expect(hasAccess).toBe(false);
    expect(accessService.hasPermission).toHaveBeenCalledTimes(0);
});

test('should verify permission for root resource', async () => {
    const accessService = {
        hasPermission: vi.fn(),
    } as PermissionChecker;

    const func = rbacMiddleware(
        config,
        { featureToggleStore, segmentStore },
        accessService,
    );

    const cb = vi.fn();
    const req: any = {
        user,
        params: {},
    };

    func(req, undefined, cb);

    await req.checkRbac(perms.ADMIN);

    expect(accessService.hasPermission).toHaveBeenCalledTimes(1);
    expect(accessService.hasPermission).toHaveBeenCalledWith(
        req.user,
        [perms.ADMIN],
        undefined,
        undefined,
    );
});

test('should lookup projectId from params', async () => {
    const accessService = {
        hasPermission: vi.fn(),
    } as PermissionChecker;

    const func = rbacMiddleware(
        config,
        { featureToggleStore, segmentStore },
        accessService,
    );

    const cb = vi.fn();
    const req: any = {
        user,
        params: {
            projectId: 'some-proj',
        },
    };

    func(req, undefined, cb);

    await req.checkRbac(perms.UPDATE_PROJECT);

    expect(accessService.hasPermission).toHaveBeenCalledWith(
        req.user,
        [perms.UPDATE_PROJECT],
        req.params.projectId,
        undefined,
    );
});

test('should lookup projectId from feature flag', async () => {
    const projectId = 'some-project-33';
    const featureName = 'some-feature-flag';

    const accessService = {
        hasPermission: vi.fn(),
    } as PermissionChecker;

    featureToggleStore.getProjectId = vi.fn().mockReturnValue(projectId);

    const func = rbacMiddleware(
        config,
        { featureToggleStore, segmentStore },
        accessService,
    );

    const cb = vi.fn();
    const req: any = {
        user,
        params: {
            featureName,
        },
    };

    func(req, undefined, cb);

    await req.checkRbac(perms.UPDATE_FEATURE);

    expect(accessService.hasPermission).toHaveBeenCalledWith(
        req.user,
        [perms.UPDATE_FEATURE],
        projectId,
        undefined,
    );
});

test('should lookup projectId from data', async () => {
    const projectId = 'some-project-33';
    const featureName = 'some-feature-flag';

    const accessService = {
        hasPermission: vi.fn(),
    } as PermissionChecker;

    const func = rbacMiddleware(
        config,
        { featureToggleStore, segmentStore },
        accessService,
    );

    const cb = vi.fn();
    const req: any = {
        user,
        params: {},
        body: {
            featureName,
            project: projectId,
        },
    };

    func(req, undefined, cb);

    await req.checkRbac(perms.CREATE_FEATURE);

    expect(accessService.hasPermission).toHaveBeenCalledWith(
        req.user,
        [perms.CREATE_FEATURE],
        projectId,
        undefined,
    );
});

test('Does not double check permission if not changing project when updating flag', async () => {
    const oldProjectId = 'some-project-34';
    const featureName = 'some-feature-flag';
    const accessService = {
        hasPermission: vi.fn().mockReturnValue(true),
    } as PermissionChecker;
    featureToggleStore.getProjectId = vi.fn().mockReturnValue(oldProjectId);

    const func = rbacMiddleware(
        config,
        { featureToggleStore, segmentStore },
        accessService,
    );
    const cb = vi.fn();
    const req: any = {
        user,
        params: { featureName },
        body: { featureName, project: oldProjectId },
    };
    func(req, undefined, cb);

    await req.checkRbac(perms.UPDATE_FEATURE);
    expect(accessService.hasPermission).toHaveBeenCalledTimes(1);
    expect(accessService.hasPermission).toHaveBeenCalledWith(
        req.user,
        [perms.UPDATE_FEATURE],
        oldProjectId,
        undefined,
    );
});

test('CREATE_TAG_TYPE does not need projectId', async () => {
    const accessService = {
        hasPermission: vi.fn().mockReturnValue(true),
    } as PermissionChecker;

    const func = rbacMiddleware(
        config,
        { featureToggleStore, segmentStore },
        accessService,
    );
    const cb = vi.fn();
    const req: any = {
        user,
        params: {},
        body: { name: 'new-tag-type', description: 'New tag type for testing' },
    };
    func(req, undefined, cb);

    await req.checkRbac(perms.CREATE_TAG_TYPE);
    expect(accessService.hasPermission).toHaveBeenCalledTimes(1);
    expect(accessService.hasPermission).toHaveBeenCalledWith(
        req.user,
        [perms.CREATE_TAG_TYPE],
        undefined,
        undefined,
    );
});

test('UPDATE_TAG_TYPE does not need projectId', async () => {
    const accessService = {
        hasPermission: vi.fn().mockReturnValue(true),
    } as PermissionChecker;

    const func = rbacMiddleware(
        config,
        { featureToggleStore, segmentStore },
        accessService,
    );
    const cb = vi.fn();
    const req: any = {
        user,
        params: {},
        body: { name: 'new-tag-type', description: 'New tag type for testing' },
    };
    func(req, undefined, cb);

    await req.checkRbac(perms.UPDATE_TAG_TYPE);
    expect(accessService.hasPermission).toHaveBeenCalledTimes(1);
    expect(accessService.hasPermission).toHaveBeenCalledWith(
        req.user,
        [perms.UPDATE_TAG_TYPE],
        undefined,
        undefined,
    );
});

test('DELETE_TAG_TYPE does not need projectId', async () => {
    const accessService = {
        hasPermission: vi.fn().mockReturnValue(true),
    } as PermissionChecker;

    const func = rbacMiddleware(
        config,
        { featureToggleStore, segmentStore },
        accessService,
    );
    const cb = vi.fn();
    const req: any = {
        user,
        params: {},
        body: { name: 'new-tag-type', description: 'New tag type for testing' },
    };
    func(req, undefined, cb);

    await req.checkRbac(perms.DELETE_TAG_TYPE);
    expect(accessService.hasPermission).toHaveBeenCalledTimes(1);
    expect(accessService.hasPermission).toHaveBeenCalledWith(
        req.user,
        [perms.DELETE_TAG_TYPE],
        undefined,
        undefined,
    );
});

test('should not expect featureName for UPDATE_FEATURE when projectId specified', async () => {
    const projectId = 'some-project-33';

    const accessService = {
        hasPermission: vi.fn(),
    } as PermissionChecker;

    const func = rbacMiddleware(
        config,
        { featureToggleStore, segmentStore },
        accessService,
    );

    const cb = vi.fn();
    const req: any = {
        user,
        params: {},
        body: {
            project: projectId,
        },
    };

    func(req, undefined, cb);

    await req.checkRbac(perms.UPDATE_FEATURE);

    expect(accessService.hasPermission).toHaveBeenCalledWith(
        req.user,
        [perms.UPDATE_FEATURE],
        projectId,
        undefined,
    );
});

const segmentUpdateRequest = async ({
    hasPermission,
    segmentProject,
    body,
    id,
}: {
    hasPermission: PermissionChecker['hasPermission'];
    segmentProject: string | undefined;
    body: object;
    id?: string;
}) => {
    const segment = await segmentStore.create(
        {
            name: 'segment',
            project: segmentProject,
            constraints: [],
            createdAt: new Date(),
        },
        { username: 'creator' },
    );

    const middleware = rbacMiddleware(
        config,
        { featureToggleStore, segmentStore },
        { hasPermission },
    );
    const req: any = {
        user,
        params: { id: id ?? String(segment.id) },
        body,
    };
    middleware(req, undefined, () => {});

    return req;
};

test('a user cannot update a segment in a project they lack access to by naming a project they can access in the body', async () => {
    const req = await segmentUpdateRequest({
        hasPermission: async (_user, _permissions, projectId) =>
            projectId === 'my-project',
        segmentProject: 'someone-elses-project',
        body: { project: 'my-project' },
    });

    const allowed = await req.checkRbac([
        perms.UPDATE_SEGMENT,
        perms.UPDATE_PROJECT_SEGMENT,
    ]);

    expect(allowed).toBe(false);
});

test('a user can update a segment in a project they have access to', async () => {
    const req = await segmentUpdateRequest({
        hasPermission: async (_user, _permissions, projectId) =>
            projectId === 'my-project',
        segmentProject: 'my-project',
        body: { project: 'my-project' },
    });

    const allowed = await req.checkRbac([
        perms.UPDATE_SEGMENT,
        perms.UPDATE_PROJECT_SEGMENT,
    ]);

    expect(allowed).toBe(true);
});

test('a user with the instance-wide update-segment permission can update a global segment', async () => {
    const req = await segmentUpdateRequest({
        hasPermission: async (_user, permissions) =>
            permissions.includes(perms.UPDATE_SEGMENT),
        segmentProject: undefined,
        body: {},
    });

    const allowed = await req.checkRbac([
        perms.UPDATE_SEGMENT,
        perms.UPDATE_PROJECT_SEGMENT,
    ]);

    expect(allowed).toBe(true);
});

test('a segment id that is not a number is rejected as bad data', async () => {
    const req = await segmentUpdateRequest({
        hasPermission: async () => true,
        segmentProject: undefined,
        body: {},
        id: 'not-a-number',
    });

    await expect(
        req.checkRbac([perms.UPDATE_SEGMENT, perms.UPDATE_PROJECT_SEGMENT]),
    ).rejects.toThrow(BadDataError);
});

test('a user with permission is let through to the route for a segment that does not exist', async () => {
    const req = await segmentUpdateRequest({
        hasPermission: async (_user, permissions) =>
            permissions.includes(perms.UPDATE_SEGMENT),
        segmentProject: undefined,
        body: {},
        id: '9999',
    });

    const allowed = await req.checkRbac([
        perms.UPDATE_SEGMENT,
        perms.UPDATE_PROJECT_SEGMENT,
    ]);

    expect(allowed).toBe(true);
});

test('a user without permission is denied for a segment that does not exist', async () => {
    const req = await segmentUpdateRequest({
        hasPermission: async () => false,
        segmentProject: undefined,
        body: {},
        id: '9999',
    });

    const allowed = await req.checkRbac([
        perms.UPDATE_SEGMENT,
        perms.UPDATE_PROJECT_SEGMENT,
    ]);

    expect(allowed).toBe(false);
});

test('a segment id in hex notation is authorized against the segment the route will update', async () => {
    for (const project of ['allowed-project', 'other-project']) {
        await segmentStore.create(
            { name: project, constraints: [], project, createdAt: new Date() },
            { username: 'creator' },
        );
    }
    const middleware = rbacMiddleware(
        config,
        { featureToggleStore, segmentStore },
        {
            hasPermission: async (_user, _permissions, projectId) =>
                projectId === 'allowed-project',
        },
    );
    const req: any = { user, params: { id: '0x1' }, body: {} };
    middleware(req, undefined, () => {});

    const allowed = await req.checkRbac([
        perms.UPDATE_SEGMENT,
        perms.UPDATE_PROJECT_SEGMENT,
    ]);

    expect(allowed).toBe(false);
});
