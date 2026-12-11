import { expect, test } from 'vitest';
import { findCurrentRoute, isWithinPath } from './createPageMatcher.ts';

test.each([
    '/admin/roles',
    '/admin/roles/project-roles',
])('treats %s as inside /admin/roles', (pathname) => {
    expect(isWithinPath(pathname, '/admin/roles')).toBe(true);
});

test.each([
    '/admin/rolesets',
    '/admin',
])('does not treat %s, which only shares part of the path, as inside /admin/roles', (pathname) => {
    expect(isWithinPath(pathname, '/admin/roles')).toBe(false);
});

const routes = [
    { path: '/admin', end: true },
    { path: '/admin/roles' },
    { path: '/admin/roles/project-roles' },
];

test.each([
    ['/admin', '/admin'],
    ['/admin/roles', '/admin/roles'],
    ['/admin/roles/1/edit', '/admin/roles'],
    ['/admin/roles/project-roles', '/admin/roles/project-roles'],
    ['/admin/roles/project-roles/1/edit', '/admin/roles/project-roles'],
])('resolves %s to the most specific route, %s', (pathname, expected) => {
    expect(findCurrentRoute(pathname, routes)?.path).toBe(expected);
});

test('matches an end route only on its exact path', () => {
    expect(findCurrentRoute('/admin/users', routes)).toBeUndefined();
});
