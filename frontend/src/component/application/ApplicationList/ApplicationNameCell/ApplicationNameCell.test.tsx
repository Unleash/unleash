import { expect, test } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { render } from 'utils/testRenderer';
import {
    READ_CLIENT_API_TOKEN,
    READ_FRONTEND_API_TOKEN,
} from '@server/types/permissions';
import { ApplicationNameCell } from './ApplicationNameCell.tsx';

const DAY = 24 * 60 * 60 * 1000;
const inDays = (days: number) =>
    new Date(Date.now() + days * DAY).toISOString();

const tokenReader = {
    permissions: [
        { permission: READ_CLIENT_API_TOKEN },
        { permission: READ_FRONTEND_API_TOKEN },
    ],
};

test('marks an application whose linked token expires soon and says why on hover', async () => {
    render(
        <>
            <ApplicationNameCell
                appName='expiring'
                linkedTokens={[
                    { environment: 'development', expiresAt: inDays(3) },
                ]}
            />
            <ApplicationNameCell
                appName='fine'
                linkedTokens={[
                    { environment: 'development', expiresAt: inDays(90) },
                    { environment: 'production', expiresAt: null },
                ]}
            />
        </>,
        tokenReader,
    );

    const notice = '1 token in Development expires within 3 days';
    const warning = await screen.findByRole('img', { name: notice });
    expect(screen.getAllByRole('img')).toEqual([warning]);

    await userEvent.hover(warning);

    await screen.findByRole('tooltip', { name: notice });
    expect(screen.getByRole('link', { name: /expiring/ })).toContainElement(
        warning,
    );
});

test('says an environment has no working token only to someone who reads every token type', async () => {
    const expired = [{ environment: 'development', expiresAt: inDays(-1) }];
    const { unmount } = render(
        <ApplicationNameCell appName='expired' linkedTokens={expired} />,
        tokenReader,
    );

    await screen.findByRole('img', {
        name: 'Development has no working token: its token has expired',
    });
    unmount();

    render(<ApplicationNameCell appName='expired' linkedTokens={expired} />);

    await screen.findByText('expired');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
});
