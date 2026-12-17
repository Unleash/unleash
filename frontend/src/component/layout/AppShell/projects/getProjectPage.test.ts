import { expect, test } from 'vitest';
import { getProjectPage } from './getProjectPage.ts';

test.each([
    ['/projects/alpha', 'flags'],
    ['/projects/alpha/features/my-flag', 'flags'],
    ['/projects/alpha/surveys', 'surveys'],
    ['/projects/alpha/change-requests/1', 'change-requests'],
    ['/projects/alpha/applications', 'applications'],
    ['/projects/alpha/logs', 'logs'],
    ['/projects/alpha/settings/access', 'settings'],
])('%s is the %s page of the project', (pathname, page) => {
    expect(getProjectPage(pathname, 'alpha')).toBe(page);
});

test.each([
    '/projects/beta',
    '/projects/alphabet',
    '/projects',
    '/personal',
])('%s is not a page of the project', (pathname) => {
    expect(getProjectPage(pathname, 'alpha')).toBeUndefined();
});
