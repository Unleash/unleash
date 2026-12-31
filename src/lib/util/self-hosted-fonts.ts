import fs from 'node:fs';
import path from 'node:path';

export const SELF_HOSTED_FONT_STYLESHEETS = [
    'sen.css',
    'material-symbols-outlined.css',
];

const statOrUndefined = (target: string): fs.Stats | undefined => {
    try {
        return fs.statSync(target);
    } catch {
        return undefined;
    }
};

/**
 * Throws when a self-hosted fonts path is set but cannot be used, so Unleash
 * refuses to start instead of starting without fonts. `undefined` means the
 * option is not set and is accepted. The font files that the stylesheets
 * point to are not checked.
 *
 * @param fontsPath the configured path, or undefined when it is not set
 * @param setting the name of the setting that supplied the path, for the message
 */
export const assertSelfHostedFontsPath = (
    fontsPath: string | undefined,
    setting: string,
): void => {
    if (fontsPath === undefined) {
        return;
    }
    if (fontsPath.trim() === '') {
        throw new Error(
            `${setting} is set to "${fontsPath}" but it is empty. Set it to the folder that holds ${SELF_HOSTED_FONT_STYLESHEETS.join(' and ')}, or leave it unset to use Google Fonts.`,
        );
    }
    const folder = statOrUndefined(fontsPath);
    if (!folder) {
        throw new Error(
            `${setting} is set to "${fontsPath}" but the folder does not exist`,
        );
    }
    if (!folder.isDirectory()) {
        throw new Error(
            `${setting} is set to "${fontsPath}" but it is not a folder`,
        );
    }
    const problems: string[] = [];
    for (const stylesheet of SELF_HOSTED_FONT_STYLESHEETS) {
        const file = statOrUndefined(path.join(fontsPath, stylesheet));
        if (!file) {
            problems.push(`${stylesheet} is missing`);
        } else if (!file.isFile()) {
            problems.push(`${stylesheet} is not a file`);
        }
    }
    if (problems.length > 0) {
        throw new Error(
            `${setting} is set to "${fontsPath}" but ${problems.join(' and ')} in that folder`,
        );
    }
};
