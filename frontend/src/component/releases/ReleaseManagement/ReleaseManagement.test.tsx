import { screen } from '@testing-library/react';
import { render } from 'utils/testRenderer';
import { expect, test } from 'vitest';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import { ReleaseManagement } from './ReleaseManagement.tsx';

const server = testServerSetup();

test('renders the global release templates', async () => {
    testServerRoute(server, '/api/admin/ui-config', {
        versionInfo: { current: { enterprise: '1.0.0' } },
    });
    testServerRoute(server, '/api/admin/release-plan-templates', [
        { id: '1', name: 'Global template 1' },
        { id: '2', name: 'Global template 2' },
    ]);

    render(<ReleaseManagement />);

    expect(await screen.findByText('Global template 1')).toBeInTheDocument();
    expect(screen.getByText('Global template 2')).toBeInTheDocument();
});

test.each([
    {
        plan: 'Pro',
        uiConfig: {
            environment: 'Pro',
            versionInfo: { current: { enterprise: '1.0.0' } },
        },
    },
    {
        plan: 'OSS',
        uiConfig: { versionInfo: { current: { oss: '1.0.0' } } },
    },
])('shows an upgrade prompt instead of the templates on $plan', async ({
    uiConfig,
}) => {
    testServerRoute(server, '/api/admin/ui-config', uiConfig);

    render(<ReleaseManagement />);

    expect(await screen.findByText('Enterprise feature')).toBeInTheDocument();
    expect(
        screen.queryByRole('button', { name: 'New template' }),
    ).not.toBeInTheDocument();
    expect(
        screen.getByRole('link', { name: 'Read about Release templates' }),
    ).toBeInTheDocument();
});
