export const isLocalhostDomain = (hostname = window.location.hostname) =>
    /^localhost$|^127(?:\.[0-9]+){0,2}\.[0-9]+$|^\[?(?:0*:)*?:?0*1\]?$/.test(
        hostname,
    );
