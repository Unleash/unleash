import { compareKeys } from './client-sdk-usage-store.js';

test('keys that differ only in Unicode normalization are not equal', () => {
    const precomposed = JSON.stringify(['production', 'é']);
    const decomposed = JSON.stringify(['production', 'é']);

    expect(compareKeys(precomposed, decomposed)).not.toBe(0);
    expect(Math.sign(compareKeys(precomposed, decomposed))).toBe(
        -Math.sign(compareKeys(decomposed, precomposed)),
    );
});
