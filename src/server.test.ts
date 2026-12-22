import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const start = vi.hoisted(() => vi.fn());
vi.mock('./lib/server-impl.js', () => ({ start }));

beforeEach(() => {
    vi.resetModules();
    start.mockReset();
});

afterEach(() => {
    vi.restoreAllMocks();
});

test('prints one Cloud trial line after Unleash has started', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    start.mockImplementation(async () => {
        expect(log).not.toHaveBeenCalled();
    });

    await import('./server.js');

    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith(
        expect.stringMatching(/SSO.*14-day.*utm_source=oss/),
    );
});

test('does not print the Cloud trial line when startup fails', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const exit = vi
        .spyOn(process, 'exit')
        .mockImplementation((() => {}) as never);
    start.mockRejectedValue(new Error('startup failed'));

    await import('./server.js');

    expect(exit).toHaveBeenCalledTimes(1);
    expect(log).not.toHaveBeenCalled();
});
