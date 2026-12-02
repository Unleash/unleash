import { expect, test, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import { ApplicationEvaluations } from './ApplicationEvaluations.tsx';

// jsdom has no canvas to draw on
vi.mock('react-chartjs-2', () => ({
    Line: ({ 'aria-label': label }: { 'aria-label': string }) => (
        <div role='img' aria-label={label} />
    ),
}));

const server = testServerSetup();

const evaluation = (environment: string, count: number) => ({
    environment,
    timestamp: new Date().toISOString(),
    count,
});

const setup = (
    evaluations: ReturnType<typeof evaluation>[],
    flags: Record<string, boolean> = {},
) => {
    testServerRoute(server, '/api/admin/ui-config', { flags });
    testServerRoute(server, '/api/admin/client-metrics/applications/checkout', {
        evaluations,
    });
};

const renderPanel = (allTokensVisible = true) =>
    render(
        <ApplicationEvaluations
            appName='checkout'
            environments={[
                { name: 'production', linked: true },
                { name: 'development', linked: false },
            ]}
            allTokensVisible={allTokensVisible}
        />,
    );

const environmentItem = async (name: string) =>
    (await screen.findByText(name)).closest('li') as HTMLElement;

test('shows the total and the share of each environment', async () => {
    setup([evaluation('production', 1500), evaluation('development', 500)]);
    renderPanel();

    const production = await environmentItem('Production');
    within(production).getByText('1.5K');
    within(production).getByText('75% · Has a linked token');
    const development = await environmentItem('Development');
    within(development).getByText('500');
    within(development).getByText('25% · Matched by appName');
    screen.getByText('2K');
    screen.getByText(/evaluations · last 24 hours · all environments/);
    expect(screen.queryByRole('group', { name: 'Period' })).toBeNull();
});

test('does not say how an environment is matched when tokens are hidden', async () => {
    setup([evaluation('production', 1500), evaluation('development', 500)]);
    renderPanel(false);

    within(await environmentItem('Production')).getByText(
        '75% · Has a linked token',
    );
    within(await environmentItem('Development')).getByText('25%');
});

test('says when there are no evaluations in the period', async () => {
    setup([]);
    renderPanel();

    await screen.findByText(/No flag evaluations in the last 24 hours/);
    expect(screen.queryByText('By environment')).toBeNull();
});

test('offers days when daily metrics are kept', async () => {
    setup([], { extendedUsageMetrics: true });
    server.use(
        http.get(
            '/api/admin/client-metrics/applications/checkout',
            ({ request }) =>
                HttpResponse.json({
                    evaluations:
                        new URL(request.url).searchParams.get('hoursBack') ===
                        '168'
                            ? [evaluation('production', 7000)]
                            : [],
                }),
        ),
    );
    renderPanel();

    await userEvent.click(
        await screen.findByRole('button', { name: '7 days' }),
    );

    await screen.findByText(/evaluations · last 7 days · all environments/);
    screen.getByRole('img', { name: 'Flag evaluations over the last 7 days' });
    within(await environmentItem('Production')).getByText(
        '100% · Has a linked token',
    );
});

test('says when the evaluations could not be loaded', async () => {
    setup([]);
    testServerRoute(
        server,
        '/api/admin/client-metrics/applications/checkout',
        { message: 'boom' },
        'get',
        500,
    );
    renderPanel();

    await screen.findByText(/Could not load the flag evaluations/);
});
