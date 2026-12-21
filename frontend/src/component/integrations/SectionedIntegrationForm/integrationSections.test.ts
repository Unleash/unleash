import { expect, test } from 'vitest';
import type { AddonParameterSchema, AddonTypeSchema } from 'openapi';
import {
    type IntegrationFormValues,
    summarizeSection,
    visibleSections,
} from './integrationSections.ts';

const parameter = (
    definition: Pick<AddonParameterSchema, 'name' | 'displayName'> &
        Partial<AddonParameterSchema>,
): AddonParameterSchema => ({
    type: 'text',
    required: false,
    sensitive: false,
    ...definition,
});

const sectionWith = (
    fields: string[],
    parameters: AddonParameterSchema[] = [],
) => {
    const provider: AddonTypeSchema = {
        name: 'chat',
        displayName: 'Chat',
        description: 'Posts messages',
        documentationUrl: 'https://example.com',
        events: [],
        parameters,
        sections: [{ id: 'step', title: 'Step', fields }],
    };
    return visibleSections(provider)[0];
};

const valuesWith = (
    values: Partial<IntegrationFormValues>,
): IntegrationFormValues => ({
    provider: 'chat',
    description: '',
    enabled: true,
    events: [],
    parameters: {},
    ...values,
});

const NO_PROJECT_NAMES = new Map<string, string>();

test('should never put a sensitive value in a summary', () => {
    const section = sectionWith(
        ['url'],
        [
            parameter({
                name: 'url',
                displayName: 'Webhook URL',
                sensitive: true,
            }),
        ],
    );

    const summary = summarizeSection({
        section,
        values: valuesWith({
            parameters: { url: 'https://hooks.example.com/secret' },
        }),
        projectNames: NO_PROJECT_NAMES,
    });

    expect(summary).toBe('Webhook URL set');
});

test('should show a short value as it is', () => {
    const section = sectionWith(
        ['channel'],
        [parameter({ name: 'channel', displayName: 'Channel' })],
    );

    const summary = summarizeSection({
        section,
        values: valuesWith({ parameters: { channel: 'general' } }),
        projectNames: NO_PROJECT_NAMES,
    });

    expect(summary).toBe('general');
});

test('should only say that a multi-line value is set', () => {
    const section = sectionWith(
        ['body'],
        [parameter({ name: 'body', displayName: 'Body', type: 'textfield' })],
    );

    const summary = summarizeSection({
        section,
        values: valuesWith({ parameters: { body: '{ "text": "hello" }' } }),
        projectNames: NO_PROJECT_NAMES,
    });

    expect(summary).toBe('Body set');
});

test('should count the chosen events', () => {
    const section = sectionWith(['events']);

    const summary = summarizeSection({
        section,
        values: valuesWith({ events: ['feature-created', 'feature-archived'] }),
        projectNames: NO_PROJECT_NAMES,
    });

    expect(summary).toBe('2 events');
});

test('should name the chosen projects', () => {
    const section = sectionWith(['projects']);

    const summary = summarizeSection({
        section,
        values: valuesWith({ projects: ['checkout'] }),
        projectNames: new Map([['checkout', 'Checkout']]),
    });

    expect(summary).toBe('Checkout');
});

test('should say All environments when no environment is chosen', () => {
    const section = sectionWith(['environments']);

    const summary = summarizeSection({
        section,
        values: valuesWith({ environments: [] }),
        projectNames: NO_PROJECT_NAMES,
    });

    expect(summary).toBe('All environments');
});

test('should say None for a step where nothing is filled in', () => {
    const section = sectionWith(
        ['channel'],
        [parameter({ name: 'channel', displayName: 'Channel' })],
    );

    const summary = summarizeSection({
        section,
        values: valuesWith({}),
        projectNames: NO_PROJECT_NAMES,
    });

    expect(summary).toBe('None');
});
