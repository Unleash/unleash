import { start } from './lib/server-impl.js';

try {
    await start();
    console.log(
        'SSO and hosted instances are available in a 14-day Unleash Cloud trial: https://www.getunleash.io/upgrade-unleash?utm_source=oss&utm_medium=log&utm_content=startup',
    );
} catch (error) {
    // eslint-disable-next-line no-console
    console.error(error);
    process.exit();
}
