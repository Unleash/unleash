import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import supertest from 'supertest';
import secureHeaders from './secure-headers.js';
import { createTestConfig } from '../../test/config/test-config.js';

const GOOGLE_FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

let fontsFolder: string;

beforeAll(() => {
    fontsFolder = fs.mkdtempSync(path.join(os.tmpdir(), 'unleash-fonts-csp-'));
    fs.writeFileSync(path.join(fontsFolder, 'sen.css'), '');
    fs.writeFileSync(
        path.join(fontsFolder, 'material-symbols-outlined.css'),
        '',
    );
});

afterAll(() => {
    fs.rmSync(fontsFolder, { recursive: true, force: true });
});

const getCspDirective = async (
    selfHostedFontsPath: string | undefined,
    directive: string,
): Promise<string[]> => {
    const config = createTestConfig({
        secureHeaders: true,
        server:
            selfHostedFontsPath === undefined ? {} : { selfHostedFontsPath },
    });
    const app = express();
    app.use(secureHeaders(config));
    app.get('/', (_req, res) => {
        res.status(200).send('ok');
    });

    const res = await supertest(app).get('/').expect(200);
    const csp = res.headers['content-security-policy'] as string;
    const entry = csp
        .split(';')
        .map((part) => part.trim())
        .find((part) => part.startsWith(`${directive} `));
    return (entry ?? '').split(' ').slice(1);
};

test('should allow Google font hosts in font-src and style-src by default', async () => {
    const fontSrc = await getCspDirective(undefined, 'font-src');
    const styleSrc = await getCspDirective(undefined, 'style-src');

    expect(fontSrc).toEqual([
        "'self'",
        'cdn.getunleash.io',
        ...GOOGLE_FONT_HOSTS,
    ]);
    expect(styleSrc).toEqual(
        expect.arrayContaining([
            "'self'",
            'cdn.getunleash.io',
            ...GOOGLE_FONT_HOSTS,
            'data:',
        ]),
    );
});

test('should refuse to create a config when selfHostedFontsPath is an empty string, instead of allowing Google font hosts', async () => {
    await expect(getCspDirective('', 'font-src')).rejects.toThrow(
        'server.selfHostedFontsPath',
    );
});

test('should leave Google font hosts out of font-src and style-src when selfHostedFontsPath is set', async () => {
    const fontSrc = await getCspDirective(fontsFolder, 'font-src');
    const styleSrc = await getCspDirective(fontsFolder, 'style-src');

    expect(fontSrc).toEqual(["'self'", 'cdn.getunleash.io']);
    for (const host of GOOGLE_FONT_HOSTS) {
        expect(fontSrc).not.toContain(host);
        expect(styleSrc).not.toContain(host);
    }
    expect(styleSrc).toEqual(
        expect.arrayContaining(["'self'", 'cdn.getunleash.io', 'data:']),
    );
});

test('should keep the order of the other style-src entries when selfHostedFontsPath is set', async () => {
    const withGoogle = await getCspDirective(undefined, 'style-src');
    const withoutGoogle = await getCspDirective(fontsFolder, 'style-src');

    expect(withoutGoogle).toEqual(
        withGoogle.filter((entry) => !GOOGLE_FONT_HOSTS.includes(entry)),
    );
});
