import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { warnAboutMissingSelfHostedFonts } from './self-hosted-fonts.js';

let folder: string;

const createLogger = () =>
    ({
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
        fatal: vi.fn(),
    }) as any;

beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'unleash-fonts-unit-'));
});

afterEach(() => {
    fs.rmSync(folder, { recursive: true, force: true });
});

test('does not warn when the folder holds both stylesheets', () => {
    fs.writeFileSync(path.join(folder, 'sen.css'), '');
    fs.writeFileSync(path.join(folder, 'material-symbols-outlined.css'), '');
    const logger = createLogger();

    warnAboutMissingSelfHostedFonts(folder, logger);

    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
});

test('warns when the folder does not exist', () => {
    const logger = createLogger();
    const missing = path.join(folder, 'nope');

    warnAboutMissingSelfHostedFonts(missing, logger);

    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn.mock.calls[0][0]).toContain(missing);
    expect(logger.error).not.toHaveBeenCalled();
});

test('warns about each missing stylesheet', () => {
    const logger = createLogger();

    warnAboutMissingSelfHostedFonts(folder, logger);

    expect(logger.warn).toHaveBeenCalledTimes(2);
    expect(logger.warn.mock.calls[0][0]).toContain('sen.css');
    expect(logger.warn.mock.calls[1][0]).toContain(
        'material-symbols-outlined.css',
    );
    expect(logger.error).not.toHaveBeenCalled();
});

test('warns only about the stylesheet that is missing', () => {
    fs.writeFileSync(path.join(folder, 'sen.css'), '');
    const logger = createLogger();

    warnAboutMissingSelfHostedFonts(folder, logger);

    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn.mock.calls[0][0]).toContain(
        'material-symbols-outlined.css',
    );
});
