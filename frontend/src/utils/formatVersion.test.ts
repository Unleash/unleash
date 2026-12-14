import { expect, test } from 'vitest';
import { formatEdition } from './formatVersion.ts';

test('names the Pay-as-You-Go edition after the environment', () => {
    expect(
        formatEdition({
            name: 'Unleash',
            version: '7.4.0',
            environment: 'Enterprise',
            billing: 'pay-as-you-go',
        }),
    ).toBe('Unleash Enterprise Pay-as-You-Go');
});
