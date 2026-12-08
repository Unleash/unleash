export type ServerBackedKey = {
    key: string | RegExp;
    defaultValue: unknown;
};

const toFullMatch = (pattern: RegExp) =>
    new RegExp(`^(?:${pattern.source})$`, pattern.flags);

const matches =
    (key: string) =>
    ({ key: nameOrPattern }: ServerBackedKey) =>
        typeof nameOrPattern === 'string'
            ? nameOrPattern === key
            : toFullMatch(nameOrPattern).test(key);

export const findServerBackedKey = (
    serverBackedKeys: ServerBackedKey[],
    key: string,
): ServerBackedKey | undefined => serverBackedKeys.find(matches(key));

export const isServerBackedKey = (
    serverBackedKeys: ServerBackedKey[],
    key: string,
): boolean => findServerBackedKey(serverBackedKeys, key) !== undefined;

export const serverBackedSettings = {
    newNavigation: {
        optIn: { key: 'new-navigation:v1', defaultValue: false },
        optInPopupDismissed: {
            key: 'new-navigation-popup-dismissed:v1',
            defaultValue: false,
        },
        switchBackPopupDismissed: {
            key: 'new-navigation-switch-back-popup-dismissed:v1',
            defaultValue: false,
        },
    },
    feedbackSurveys: {
        interactions: {
            key: 'feedback-module-survey-interactions:v1',
            defaultValue: [],
        },
        gracePeriod: {
            key: 'feedback-module-survey-grace:v1',
            defaultValue: '',
        },
        impressions: {
            key: 'feedback-module-survey-impressions:v1',
            defaultValue: {},
        },
        occurrences: {
            key: 'feedback-module-survey-occurrences:v1',
            defaultValue: {},
        },
    },
} as const satisfies Record<string, Record<string, ServerBackedKey>>;

export const serverBackedKeys: ServerBackedKey[] = Object.values(
    serverBackedSettings,
).flatMap((domain) => Object.values(domain));
