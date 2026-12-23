import { expect, test, vi } from 'vitest';

const start = vi.hoisted(() => vi.fn());
vi.mock('./lib/server-impl.js', () => ({ start }));

test('prints one Cloud trial line after Unleash has started', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    start.mockImplementation(async () => {
        expect(log).not.toHaveBeenCalled();
    });

    await import('./server.js');

    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('14-day'));
});
