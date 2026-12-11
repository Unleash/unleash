import { expect, test } from 'vitest';
import { screen } from '@testing-library/react';
import { render } from 'utils/testRenderer';
import { ApplicationStatus } from './ApplicationStatus.tsx';

test('says when no instance reports', () => {
    render(
        <ApplicationStatus
            environments={[{ instanceCount: 0, lastSeen: null }]}
        />,
    );

    screen.getByText('Not connected');
});

test('counts the connected environments and instances, with the most recent time one was seen', () => {
    render(
        <ApplicationStatus
            environments={[
                { instanceCount: 2, lastSeen: '2020-01-01T10:00:00.000Z' },
                { instanceCount: 3, lastSeen: new Date().toISOString() },
                { instanceCount: 0, lastSeen: null },
            ]}
        />,
    );

    screen.getByText('Connected');
    const status = screen.getByText(/2 of 3 environments · 5 instances/);
    expect(status).toHaveTextContent(/last seen/);
    expect(status).not.toHaveTextContent(/year/);
});
