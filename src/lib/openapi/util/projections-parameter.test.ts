import { projectionsParameter } from './projections-parameter.js';

test('documents the defaults and shows how to override them together', () => {
    const parameter = projectionsParameter({
        users: { default: true, description: 'Members' },
        projects: { default: false, description: 'Projects' },
    });
    expect(parameter.name).toBe('projections');
    expect(parameter.description).toContain('`users` (default on) Members');
    expect(parameter.description).toContain(
        '`projects` (default off) Projects',
    );
    expect(parameter.example).toBe('-users,projects');
});
