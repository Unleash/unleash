import { describe, expect, test } from 'vitest';
import { screen } from '@testing-library/react';
import { render } from 'utils/testRenderer';
import { UsersHeader } from './UsersHeader.tsx';
import { testServerRoute, testServerSetup } from 'utils/testServer';

describe('UsersHeader', () => {
    const server = testServerSetup();

    const renderCloudHeader = (
        ucaSignup: boolean,
        autoCreateDomainUsers: boolean,
        emailDomain = 'example.com',
    ) => {
        testServerRoute(server, '/api/admin/ui-config', {
            flags: { UNLEASH_CLOUD: true },
            versionInfo: { current: {} },
        });
        testServerRoute(server, '/api/instance/status', {
            emailDomain,
            ucaSignup,
            autoCreateDomainUsers,
        });
        render(<UsersHeader />);
    };

    test.each([
        true,
        false,
    ])('shows managed domain settings as read-only when automatic creation is %s', async (enabled) => {
        renderCloudHeader(false, enabled);
        const status = await screen.findByText(
            /Unleash Cloud manages this setting/,
        );
        expect(status).toHaveTextContent(
            `Automatic account creation for @example.com is ${enabled ? 'enabled' : 'disabled'}.`,
        );
        expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    });

    test('shows setup help when self-service signup has no domain', async () => {
        renderCloudHeader(true, false, '');
        expect(
            await screen.findByText(/Want your colleagues to join/),
        ).toBeInTheDocument();
        expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    });

    test('keeps domain settings editable for self-service signup', async () => {
        renderCloudHeader(true, true);
        expect(await screen.findByRole('switch')).toBeEnabled();
        expect(
            screen.queryByText(/Unleash Cloud manages this setting/),
        ).not.toBeInTheDocument();
    });

    test('should show LicensedUsersBox for enterprise customers that are not PAYG', async () => {
        testServerRoute(server, '/api/admin/ui-config', {
            environment: 'enterprise',
            versionInfo: {
                current: { enterprise: '1.0.0' },
            },
            billing: 'enterprise',
        });

        render(<UsersHeader />);

        expect(
            await screen.findByText('Seats used over the last 30 days'),
        ).toBeInTheDocument();
    });

    test('should not show LicensedUsersBox for enterprise customers with PAYG billing', async () => {
        testServerRoute(server, '/api/admin/ui-config', {
            environment: 'enterprise',
            versionInfo: {
                current: { enterprise: '1.0.0' },
            },
            billing: 'pay-as-you-go',
        });

        render(<UsersHeader />);

        expect(
            screen.queryByText('Seats used over the last 30 days'),
        ).not.toBeInTheDocument();
    });

    test('should not show LicensedUsersBox for Pro customers', async () => {
        testServerRoute(server, '/api/admin/ui-config', {
            environment: 'pro',
            versionInfo: {
                current: {},
            },
            billing: 'pro',
        });

        render(<UsersHeader />);

        expect(
            screen.queryByText('Seats used over the last 30 days'),
        ).not.toBeInTheDocument();
    });

    test('should not show LicensedUsersBox for OSS users', async () => {
        testServerRoute(server, '/api/admin/ui-config', {
            environment: 'OSS',
            versionInfo: {
                current: {},
            },
        });

        render(<UsersHeader />);

        expect(
            screen.queryByText('Seats used over the last 30 days'),
        ).not.toBeInTheDocument();
    });
});
