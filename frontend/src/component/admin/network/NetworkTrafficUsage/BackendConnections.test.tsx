import { expect, onTestFinished, test, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import ToastRenderer from 'component/common/ToastRenderer/ToastRenderer';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import { BackendConnections } from './BackendConnections.tsx';

vi.hoisted(() => {
    vi.useFakeTimers({ now: new Date(2026, 11, 15), toFake: ['Date'] });
});

vi.mock('react-chartjs-2', () => ({
    Bar: ({ 'aria-label': label }: { 'aria-label': string }) => (
        <div role='img' aria-label={label} />
    ),
}));

const server = testServerSetup();

const setupApi = (flags: Record<string, boolean>) => {
    testServerRoute(server, '/api/admin/ui-config', {
        environment: 'Enterprise',
        versionInfo: { current: { enterprise: 'version' } },
        flags,
    });
    testServerRoute(server, '/api/admin/metrics/connection', {
        grouping: 'daily',
        dateRange: { from: '2026-12-01', to: '2026-12-31' },
        apiData: [],
    });
};

const recordSavedFiles = () => {
    const names: string[] = [];
    const createObjectURL = URL.createObjectURL;
    const revokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = () => 'blob:usage';
    URL.revokeObjectURL = () => {};
    const click = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(function (this: HTMLAnchorElement) {
            names.push(this.download);
        });
    onTestFinished(() => {
        click.mockRestore();
        URL.createObjectURL = createObjectURL;
        URL.revokeObjectURL = revokeObjectURL;
    });
    return { names };
};

test('offers a CSV download when billingByProjectUI is on', async () => {
    setupApi({ billingByProjectUI: true });

    render(<BackendConnections />);

    expect(
        await screen.findByRole('button', { name: 'Download CSV' }),
    ).toBeInTheDocument();
});

test('does not offer a CSV download when billingByProjectUI is off', async () => {
    setupApi({ billingByProjectUI: false });

    render(<BackendConnections />);

    await screen.findByRole('button', { name: 'Current month' });
    expect(
        screen.queryByRole('button', { name: 'Download CSV' }),
    ).not.toBeInTheDocument();
});

test('downloads usage by project as CSV for the selected period', async () => {
    setupApi({ billingByProjectUI: true });
    const requests: Request[] = [];
    server.use(
        http.get('/api/admin/metrics/usage', ({ request }) => {
            requests.push(request);
            return new HttpResponse('', {
                headers: { 'Content-Type': 'text/csv' },
            });
        }),
    );
    const saved = recordSavedFiles();
    const user = userEvent.setup();

    render(<BackendConnections />);
    await user.click(
        await screen.findByRole('button', { name: 'Current month' }),
    );
    await user.click(screen.getByRole('button', { name: 'Last 3 months' }));
    await user.click(
        await screen.findByRole('button', { name: 'Download CSV' }),
    );

    await waitFor(() =>
        expect(saved.names).toStrictEqual([
            'usage-by-project_2026-09-01_2026-12-31.csv',
        ]),
    );
    expect(requests).toHaveLength(1);
    expect(new URL(requests[0].url).search).toBe(
        '?from=2026-09-01&to=2026-12-31',
    );
    expect(requests[0].headers.get('Accept')).toBe('text/csv');
});

test('shows an error and saves no file when the CSV download fails', async () => {
    setupApi({ billingByProjectUI: true });
    testServerRoute(server, '/api/admin/metrics/usage', {}, 'get', 500);
    const saved = recordSavedFiles();
    const user = userEvent.setup();

    render(
        <>
            <ToastRenderer />
            <BackendConnections />
        </>,
    );
    await user.click(
        await screen.findByRole('button', { name: 'Download CSV' }),
    );

    expect(
        await screen.findByText('Action could not be performed'),
    ).toBeInTheDocument();
    expect(saved.names).toStrictEqual([]);
});
