import { parseProjections } from './parse-projections.js';

const definitions = {
    users: { default: true, description: 'Members' },
    projects: { default: false, description: 'Projects' },
};

test.each([
    { value: undefined, users: true, projects: false },
    { value: 'projects', users: true, projects: true },
    { value: '-users', users: false, projects: false },
    { value: '-users, projects', users: false, projects: true },
])('overrides only named projections for $value', ({
    value,
    users,
    projects,
}) => {
    const selection = parseProjections(value, definitions);
    expect(selection.includes('users')).toBe(users);
    expect(selection.includes('projects')).toBe(projects);
});

test.each([
    '',
    'projects,',
    '-users,unknown',
    '-users,-users',
    'users,-users',
    '-users,toString',
    '-users,*',
])('uses all defaults for %j', (value) => {
    const selection = parseProjections(value, definitions);
    expect(selection.includes('users')).toBe(true);
    expect(selection.includes('projects')).toBe(false);
});
