import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    type IUnleashTest,
    setupAppWithCustomConfig,
} from '../helpers/test-helper.js';
import dbInit, { type ITestDb } from '../helpers/database-init.js';
import getLogger from '../../fixtures/no-logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const SEN_CSS = '/* test sen */\n@font-face { font-family: "Sen"; }\n';
const MATERIAL_SYMBOLS_CSS =
    '/* test material symbols */\n@font-face { font-family: "Material Symbols Outlined"; }\n';
const WOFF2_BYTES = Buffer.from([0x77, 0x4f, 0x46, 0x32, 0x00, 0x01]);

let appWithFonts: IUnleashTest;
let appWithoutFonts: IUnleashTest;
let db: ITestDb;
let publicFolder: string;
let fontsFolder: string;

beforeAll(async () => {
    // loadIndexHTML requires an index.html in publicFolder and serve-favicon
    // stats favicon.ico at startup, so use a temp public folder that holds both.
    publicFolder = fs.mkdtempSync(path.join(os.tmpdir(), 'unleash-public-'));
    fs.writeFileSync(
        path.join(publicFolder, 'index.html'),
        '<!doctype html><html><head></head><body></body></html>',
    );
    fs.copyFileSync(
        path.join(__dirname, '../../../../frontend/public/favicon.ico'),
        path.join(publicFolder, 'favicon.ico'),
    );

    // The operator supplies the fonts, so the test writes its own folder.
    fontsFolder = fs.mkdtempSync(path.join(os.tmpdir(), 'unleash-fonts-'));
    fs.writeFileSync(path.join(fontsFolder, 'sen.css'), SEN_CSS);
    fs.writeFileSync(
        path.join(fontsFolder, 'material-symbols-outlined.css'),
        MATERIAL_SYMBOLS_CSS,
    );
    fs.writeFileSync(path.join(fontsFolder, 'sen.woff2'), WOFF2_BYTES);

    db = await dbInit('fonts_api', getLogger);
    appWithFonts = await setupAppWithCustomConfig(
        db.stores,
        { publicFolder, server: { selfHostedFontsPath: fontsFolder } },
        db.rawDatabase,
    );
    appWithoutFonts = await setupAppWithCustomConfig(
        db.stores,
        { publicFolder },
        db.rawDatabase,
    );
});

afterAll(async () => {
    await appWithFonts?.destroy();
    await appWithoutFonts?.destroy();
    await db?.destroy();
    fs.rmSync(publicFolder, { recursive: true, force: true });
    fs.rmSync(fontsFolder, { recursive: true, force: true });
});

test('serves sen.css from the configured fonts folder', async () => {
    const res = await appWithFonts.request
        .get('/fonts/sen.css')
        .expect('Content-Type', /text\/css/)
        .expect(200);

    expect(res.text).toBe(SEN_CSS);
    expect(res.headers['cache-control']).not.toContain('immutable');
});

test('serves material-symbols-outlined.css from the configured fonts folder', async () => {
    const res = await appWithFonts.request
        .get('/fonts/material-symbols-outlined.css')
        .expect('Content-Type', /text\/css/)
        .expect(200);

    expect(res.text).toBe(MATERIAL_SYMBOLS_CSS);
    expect(res.headers['cache-control']).not.toContain('immutable');
});

test('serves a woff2 file from the configured fonts folder', async () => {
    const res = await appWithFonts.request
        .get('/fonts/sen.woff2')
        .expect('Content-Type', /font\/woff2/)
        .expect(200);

    expect(res.headers['cache-control']).not.toContain('immutable');
    expect(Number(res.headers['content-length'])).toBe(WOFF2_BYTES.length);
});

test('does not serve /fonts/sen.css without the option', async () => {
    const res = await appWithoutFonts.request.get('/fonts/sen.css');

    expect(res.headers['content-type'] ?? '').not.toMatch(/text\/css/);
    expect(res.text).not.toContain('test sen');
});
