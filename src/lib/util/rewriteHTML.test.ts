import fs from 'node:fs';
import path from 'node:path';
import { rewriteHTML } from './rewriteHTML.js';
import { fileURLToPath } from 'node:url';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const input = fs
    .readFileSync(path.join(__dirname, '../../test/examples', 'index.html'))
    .toString();

test('rewriteHTML substitutes meta tag with existing rewrite value', () => {
    const result = rewriteHTML(input, '/hosted');
    expect(
        result.includes('<meta name="baseUriPath" content="/hosted" />'),
    ).toBe(true);
});

test('rewriteHTML substitutes meta tag with empty value', () => {
    const result = rewriteHTML(input, '');
    expect(result.includes('<meta name="baseUriPath" content="" />')).toBe(
        true,
    );
});

test('rewriteHTML substitutes asset paths correctly with baseUriPath', () => {
    const result = rewriteHTML(input, '/hosted');
    expect(
        result.includes(
            '<script type="module" crossorigin src="/hosted/static/index',
        ),
    ).toBe(true);
});

test('rewriteHTML substitutes asset paths correctly without baseUriPath', () => {
    const result = rewriteHTML(input, '');
    expect(
        result.includes('<script type="module" crossorigin src="/static/index'),
    ).toBe(true);
});

test('rewriteHTML substitutes asset paths correctly with cdnPrefix', () => {
    const result = rewriteHTML(input, '', 'https://cdn.getunleash.io/v4.1.0');
    expect(
        result.includes(
            '<script type="module" crossorigin src="https://cdn.getunleash.io/v4.1.0/static/index',
        ),
    ).toBe(true);
});

test('rewriteHTML swaps out faviconPath if cdnPrefix is set', () => {
    const result = rewriteHTML(input, '', 'https://cdn.getunleash.io/v4.1.0');
    expect(
        result.includes(
            '<link rel="icon" href="https://cdn.getunleash.io/v4.1.0/favicon.ico" />',
        ),
    ).toBe(true);
});

const senGoogleStylesheet =
    'https://fonts.googleapis.com/css2?family=Sen:wght@400;500;600;700;800&display=swap';
const materialSymbolsGoogleStylesheet =
    'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0,0';

test('rewriteHTML replaces the font links placeholder with Google links by default', () => {
    const result = rewriteHTML(input, '');
    expect(result).not.toContain('::fontLinks::');
    expect(result).toContain(
        '<link rel="preconnect" href="https://fonts.googleapis.com" />',
    );
    expect(result).toContain(
        '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />',
    );
    expect(result).toContain(`href="${senGoogleStylesheet}"`);
    expect(result).toContain(`href="${materialSymbolsGoogleStylesheet}"`);
    expect(result).not.toContain('/fonts/');
});

test('rewriteHTML keeps Google font links with cdnPrefix when selfHostedFontsPath is not set', () => {
    const result = rewriteHTML(
        input,
        '/unleash',
        'https://cdn.getunleash.io/v4.1.0',
    );
    expect(result).toContain(`href="${senGoogleStylesheet}"`);
    expect(result).toContain(`href="${materialSymbolsGoogleStylesheet}"`);
    expect(result).not.toContain('/fonts/');
});

test('rewriteHTML replaces the font links placeholder with /fonts links when selfHostedFontsPath is set', () => {
    const result = rewriteHTML(
        input,
        '/hosted',
        undefined,
        undefined,
        undefined,
        '/some/dir',
    );
    expect(result).not.toContain('::fontLinks::');
    expect(result).toContain(
        '<link rel="stylesheet" href="/hosted/fonts/sen.css" />',
    );
    expect(result).toContain(
        '<link rel="stylesheet" href="/hosted/fonts/material-symbols-outlined.css" />',
    );
    expect(result).not.toContain('googleapis');
    expect(result).not.toContain('gstatic');
    expect(result).not.toContain('preconnect');
});

test('rewriteHTML self-hosted font links use baseUriPath, not cdnPrefix', () => {
    const result = rewriteHTML(
        input,
        '',
        'https://cdn.getunleash.io/v4.1.0',
        undefined,
        undefined,
        '/some/dir',
    );
    expect(result).toContain('href="/fonts/sen.css"');
    expect(result).toContain('href="/fonts/material-symbols-outlined.css"');
    expect(result).not.toContain('cdn.getunleash.io/v4.1.0/fonts');
});

test('rewriteHTML sets favicon path to root', () => {
    const result = rewriteHTML(input, '');
    expect(result.includes('<link rel="icon" href="/favicon.ico" />')).toBe(
        true,
    );
});
