import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { assertSelfHostedFontsPath } from './self-hosted-fonts.js';

const SETTING = 'SELF_HOSTED_FONTS_PATH';

let folder: string;

beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'unleash-fonts-unit-'));
});

afterEach(() => {
    fs.rmSync(folder, { recursive: true, force: true });
});

const writeStylesheet = (name: string) =>
    fs.writeFileSync(path.join(folder, name), '');

test('accepts a path that is not set', () => {
    expect(() => assertSelfHostedFontsPath(undefined, SETTING)).not.toThrow();
});

test('accepts a folder that holds both stylesheets as files', () => {
    writeStylesheet('sen.css');
    writeStylesheet('material-symbols-outlined.css');

    expect(() => assertSelfHostedFontsPath(folder, SETTING)).not.toThrow();
});

test('does not check the font files the stylesheets point to', () => {
    writeStylesheet('sen.css');
    writeStylesheet('material-symbols-outlined.css');
    fs.writeFileSync(
        path.join(folder, 'sen.css'),
        "@font-face { src: url('/fonts/does-not-exist.woff2'); }",
    );

    expect(() => assertSelfHostedFontsPath(folder, SETTING)).not.toThrow();
});

test.each([
    ['empty', ''],
    ['only spaces', '   '],
    ['only whitespace characters', ' \t\n '],
])('throws when the path is %s', (_description, value) => {
    expect(() => assertSelfHostedFontsPath(value, SETTING)).toThrow(SETTING);
    expect(() => assertSelfHostedFontsPath(value, SETTING)).toThrow(
        /empty|whitespace/,
    );
});

test('throws when the folder does not exist', () => {
    const missing = path.join(folder, 'nope');

    expect(() => assertSelfHostedFontsPath(missing, SETTING)).toThrow(
        `${SETTING} is set to "${missing}" but the folder does not exist`,
    );
});

test('throws when the path is a file and not a folder', () => {
    writeStylesheet('sen.css');
    const file = path.join(folder, 'sen.css');

    expect(() => assertSelfHostedFontsPath(file, SETTING)).toThrow(
        `${SETTING} is set to "${file}" but it is not a folder`,
    );
});

test('throws when sen.css is missing', () => {
    writeStylesheet('material-symbols-outlined.css');

    const call = () => assertSelfHostedFontsPath(folder, SETTING);

    expect(call).toThrow(folder);
    expect(call).toThrow('sen.css is missing');
    expect(call).not.toThrow('material-symbols-outlined.css');
});

test('throws when material-symbols-outlined.css is missing', () => {
    writeStylesheet('sen.css');

    const call = () => assertSelfHostedFontsPath(folder, SETTING);

    expect(call).toThrow(folder);
    expect(call).toThrow('material-symbols-outlined.css is missing');
    expect(call).not.toThrow('sen.css');
});

test('names both stylesheets in one error when both are missing', () => {
    let message = '';
    try {
        assertSelfHostedFontsPath(folder, SETTING);
    } catch (error) {
        message = (error as Error).message;
    }

    expect(message).toContain(SETTING);
    expect(message).toContain(folder);
    expect(message).toContain('sen.css is missing');
    expect(message).toContain('material-symbols-outlined.css is missing');
});

test('throws when a stylesheet is a folder and not a file', () => {
    writeStylesheet('material-symbols-outlined.css');
    fs.mkdirSync(path.join(folder, 'sen.css'));

    expect(() => assertSelfHostedFontsPath(folder, SETTING)).toThrow(
        'sen.css is not a file',
    );
});

test('names the setting that was given in the error', () => {
    expect(() =>
        assertSelfHostedFontsPath(
            path.join(folder, 'nope'),
            'server.selfHostedFontsPath',
        ),
    ).toThrow('server.selfHostedFontsPath is set to');
});
