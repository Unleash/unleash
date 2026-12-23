import { screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { render } from 'utils/testRenderer';
import { IntegrationProviderCards } from './IntegrationProviderCards.tsx';

test('should not let the user open an unavailable integration', () => {
    render(
        <IntegrationProviderCards
            providers={[
                {
                    name: 'webhook',
                    displayName: 'Webhook',
                    description: 'Posts messages to a URL',
                    documentationUrl: 'https://docs.example.com',
                    disabled: true,
                },
            ]}
        />,
    );

    expect(screen.getByText('Webhook')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
});
