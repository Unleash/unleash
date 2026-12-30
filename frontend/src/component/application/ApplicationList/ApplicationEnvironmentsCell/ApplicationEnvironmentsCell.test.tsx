import { expect, test } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { render } from 'utils/testRenderer';
import { ApplicationEnvironmentsCell } from './ApplicationEnvironmentsCell.tsx';

test('says an application with no recent instance is not connected', () => {
    render(<ApplicationEnvironmentsCell appName='myApp' />);

    expect(screen.getByText('Not connected')).toBeInTheDocument();
});

test('counts the connected environments and opens the application', async () => {
    render(
        <ApplicationEnvironmentsCell
            appName='my app'
            environments={['development', 'production']}
        />,
    );

    const count = screen.getByRole('button', { name: '2 environments' });
    await userEvent.hover(count);

    await screen.findByText('development');
    await screen.findByText('production');

    await userEvent.click(count);

    expect(window.location.pathname).toBe('/applications/my%20app');
});
