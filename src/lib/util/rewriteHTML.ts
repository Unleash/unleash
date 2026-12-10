const googleFontLinks = [
    '<link rel="preconnect" href="https://fonts.googleapis.com" />',
    '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />',
    '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Sen:wght@400;500;600;700;800&display=swap" />',
    '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0,0" />',
].join('\n        ');

const selfHostedFontLinks = (baseUriPath: string): string =>
    [
        `<link rel="stylesheet" href="${baseUriPath}/fonts/sen/v1/sen.css" />`,
        `<link rel="stylesheet" href="${baseUriPath}/fonts/material-symbols-outlined/v1/material-symbols-outlined.css" />`,
    ].join('\n        ');

export const rewriteHTML = (
    input: string,
    rewriteValue: string,
    cdnPrefix?: string,
    uiFlags?: string,
    unleashToken?: string,
    selfHostedFonts = false,
): string => {
    let result = input;
    result = result.replace(/::baseUriPath::/gi, rewriteValue);

    const fontLinks = selfHostedFonts
        ? selfHostedFontLinks(rewriteValue)
        : googleFontLinks;
    result = result.replace(/::fontLinks::/gi, () => fontLinks);
    result = result.replace(/::cdnPrefix::/gi, cdnPrefix || '');

    const faviconPrefix = cdnPrefix ? cdnPrefix : '';
    result = result.replace(/::faviconPrefix::/gi, faviconPrefix);

    result = result.replace(/::uiFlags::/gi, uiFlags || '{}');

    result = result.replace(/::unleashToken::/gi, unleashToken || '');

    result = result.replace(
        /\/static/gi,
        `${cdnPrefix || rewriteValue}/static`,
    );

    return result;
};
