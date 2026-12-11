import { expect, test, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import { ApplicationEvaluations } from './ApplicationEvaluations.tsx';

// jsdom has no canvas to draw on
vi.mock('react-chartjs-2', () => ({
    Bar: ({ 'aria-label': label }: { 'aria-label': string }) => (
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
    testServerRoute(server, '/api/admin/environments', {
        environments: [
            { name: 'development', type: 'development', sortOrder: 1 },
            { name: 'production', type: 'production', sortOrder: 2 },
        ],
    });
    testServerRoute(server, '/api/admin/client-metrics/applications/checkout', {
        evaluations,
    });
};

const renderPanel = () => render(<ApplicationEvaluations appName='checkout' />);

test('charts production first, and another environment when it is picked', async () => {
    setup([evaluation('production', 1500), evaluation('development', 500)]);
    renderPanel();

    await screen.findByText('1.5K');
    screen.getByText(/evaluations · last 24 hours · Production/);
    screen.getByRole('img', {
        name: 'Flag evaluations over the last 24 hours',
    });
    await userEvent.click(screen.getByRole('button', { name: /^Environment/ }));
    await userEvent.click(
        screen.getByRole('option', { name: 'Development · 500 evaluations' }),
    );

    await screen.findByText(/evaluations · last 24 hours · Development/);
    expect(screen.queryByText('1.5K')).toBeNull();
});

test('offers two days of hours, and no days when daily metrics are not kept', async () => {
    setup([evaluation('production', 1500)]);
    renderPanel();

    await userEvent.click(await screen.findByRole('button', { name: '48 h' }));

    await screen.findByText(/evaluations · last 48 hours · Production/);
    expect(screen.queryByRole('link', { name: /See the flags/ })).toBeNull();
    expect(screen.queryByRole('button', { name: '7 days' })).toBeNull();
});

test('says when there are no evaluations in the period', async () => {
    setup([]);
    renderPanel();

    await screen.findByText(/No flag evaluations in the last 24 hours/);
    expect(screen.queryByRole('img')).toBeNull();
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

    await screen.findByText(/evaluations · last 7 days · Production/);
    screen.getByRole('img', { name: 'Flag evaluations over the last 7 days' });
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

test('links to the flags evaluated in the charted environment', async () => {
    setup([evaluation('production', 1500)]);
    renderPanel();

    expect(
        await screen.findByRole('link', {
            name: 'See the flags evaluated in Production in the last 24 hours',
        }),
    ).toHaveAttribute(
        'href',
        '/applications/checkout/flags?environment=production',
    );
});
