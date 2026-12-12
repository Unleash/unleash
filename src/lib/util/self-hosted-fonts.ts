import fs from 'node:fs';
import path from 'node:path';
import type { Logger } from '../logger.js';

export const SELF_HOSTED_FONT_STYLESHEETS = [
    'sen.css',
    'material-symbols-outlined.css',
];

export const warnAboutMissingSelfHostedFonts = (
    fontsPath: string,
    logger: Logger,
): void => {
    if (!fs.existsSync(fontsPath)) {
        logger.warn(
            `The self-hosted fonts folder "${fontsPath}" does not exist. Fonts will not load until it is created.`,
        );
        return;
    }
    for (const stylesheet of SELF_HOSTED_FONT_STYLESHEETS) {
        if (!fs.existsSync(path.join(fontsPath, stylesheet))) {
            logger.warn(
                `The self-hosted fonts folder "${fontsPath}" has no ${stylesheet}. Fonts will not load until it is added.`,
            );
        }
    }
};
