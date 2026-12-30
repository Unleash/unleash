import { expect, test } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { render } from 'utils/testRenderer';
import { ApplicationProjectsCell } from './ApplicationProjectsCell.tsx';

const DAY = 24 * 60 * 60 * 1000;
const inDays = (days: number) =>
    new Date(Date.now() + days * DAY).toISOString();

test('counts the projects of the working linked tokens', () => {
    render(
        <ApplicationProjectsCell
            linkedTokens={[
                {
                    environment: 'development',
                    expiresAt: null,
                    projects: ['payments', 'default'],
                },
                {
                    environment: 'production',
                    expiresAt: inDays(30),
                    projects: ['payments'],
                },
                {
                    environment: 'production',
                    expiresAt: inDays(-1),
                    projects: ['search'],
                },
            ]}
        />,
    );

    expect(screen.getByText('2 projects')).toBeInTheDocument();
});

test('says a linked token that covers all projects does', () => {
    render(
        <ApplicationProjectsCell
            linkedTokens={[
                { environment: 'production', expiresAt: null, projects: ['*'] },
            ]}
        />,
    );

    expect(screen.getByText('All projects')).toBeInTheDocument();
});

test('points to the application when it has no linked token', async () => {
    render(<ApplicationProjectsCell />);

    await userEvent.hover(screen.getByText('—'));

    await screen.findByRole('tooltip', {
        name: 'No active linked token. Open the application to see observed projects.',
    });
});
