type ServerBackedKeyWithoutLegacyName = {
    key: string | RegExp;
    defaultValue: unknown;
    legacyLocalStorageName?: never;
};

type ServerBackedKeyWithLegacyName = {
    key: string;
    defaultValue: unknown;
    // The local storage name a value was kept under before it became a
    // server-backed key. The copy to the server reads the value from there
    // and, once saved, stores it under the key's local storage name. Only for
    // users who haven't synced this key yet: adding it to a registered key
    // needs a new key name.
    legacyLocalStorageName: string;
};

export type ServerBackedKey =
    | ServerBackedKeyWithoutLegacyName
    | ServerBackedKeyWithLegacyName;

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
    appearance: {
        theme: {
            key: 'theme:v1',
            defaultValue: 'system',
            legacyLocalStorageName: 'unleash-theme',
        },
    },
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
    productionGuard: {
        settings: {
            key: 'useFeatureStrategyProdGuardSettings:v2',
            defaultValue: { hide: false },
        },
    },
    cleanupReminders: {
        snoozedUntil: { key: 'flag-reminders:v1', defaultValue: {} },
    },
    helpButtonHints: {
        getStarted: {
            key: 'help-button-hint-seen:get-started:v1',
            defaultValue: false,
            legacyLocalStorageName: 'help-button-hint-seen:get-started:v1',
        },
        introClosed: {
            key: 'help-button-hint-seen:intro-closed:v1',
            defaultValue: false,
            legacyLocalStorageName: 'help-button-hint-seen:intro-closed:v1',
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
