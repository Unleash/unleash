import { expect, test } from 'vitest';
import { buildCoverageNotices } from './buildCoverageNotices.ts';

const flagsPath = '/applications/checkout/flags';
const projectName = (id: string) => (id === 'billing' ? 'Billing' : id);
const observed = new Map([
    ['production', ['billing', 'dx', 'eg']],
    ['development', ['billing']],
]);

test('names the projects the linked tokens of an environment do not cover', () => {
    const notices = buildCoverageNotices(
        [
            { name: 'production', linked: true, linkedProjects: ['dx'] },
            { name: 'development', linked: true, linkedProjects: ['dx'] },
        ],
        observed,
        flagsPath,
        projectName,
    );

    expect(notices).toEqual([
        {
            text: "In Production the SDKs ask for flags in projects the linked tokens don't cover: Billing, eg",
            to: '/applications/checkout/flags?environment=production',
        },
        {
            text: "In Development the SDKs ask for flags in projects the linked tokens don't cover: Billing",
            to: '/applications/checkout/flags?environment=development',
        },
    ]);
});

test('says nothing where the tokens cover every project, or no token is linked', () => {
    const notices = buildCoverageNotices(
        [
            { name: 'production', linked: true, linkedProjects: ['*'] },
            { name: 'development', linked: false, linkedProjects: [] },
        ],
        observed,
        flagsPath,
        projectName,
    );

    expect(notices).toEqual([]);
});
