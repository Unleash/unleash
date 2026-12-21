import { isPlainObject, parseJsonObject } from 'utils/plainObject';
import { PayloadType } from 'utils/variants';
import { parseTrigger, type SurveyTrigger } from './triggers/surveyTrigger.ts';

export const SURVEY_FLAG_PREFIX = 'survey';
export const SURVEY_KIND = 'unleash-survey';
export const SURVEY_TAG = { type: '__internal__', value: 'survey' };
export const SURVEY_VERSION = 1;
export const DEFAULT_RATING_SCALE = 5;
export const MIN_RATING_SCALE = 2;
export const MAX_RATING_SCALE = 10;
export const MAX_QUESTIONS = 10;

interface QuestionBase {
    id: string;
    prompt: string;
    required: boolean;
}

export type SurveyQuestion =
    | (QuestionBase & { type: 'free-text' })
    | (QuestionBase & {
          type: 'rating';
          scale: number;
          minLabel?: string;
          maxLabel?: string;
      })
    | (QuestionBase & { type: 'multi-choice'; options: string[] });

export type SurveyAnswer = number | string | string[];

export type SurveyAnswers = Record<string, SurveyAnswer>;

export interface SurveyDefinition {
    title: string | null;
    description: string | null;
    questions: SurveyQuestion[];
}

export interface SurveyTransport {
    flagName: string;
    environmentId: string;
    submitBase: string;
}

export type Survey = SurveyDefinition &
    SurveyTransport & { trigger: SurveyTrigger };

const isNonEmptyString = (value: unknown): value is string =>
    typeof value === 'string' && value.length > 0;

const parseOptionalText = (value: unknown): string | null =>
    typeof value === 'string' ? value : null;

export const parseSubmitBase = (value: unknown): string | null => {
    if (typeof value !== 'string') {
        return null;
    }
    let url: URL;
    try {
        url = new URL(value);
    } catch {
        return null;
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
        return null;
    }
    return value.replace(/\/+$/, '');
};

const parseRatingScale = (scale: unknown): number | null => {
    if (scale === undefined) {
        return DEFAULT_RATING_SCALE;
    }
    return Number.isInteger(scale) &&
        (scale as number) >= MIN_RATING_SCALE &&
        (scale as number) <= MAX_RATING_SCALE
        ? (scale as number)
        : null;
};

const parseScaleLabels = (
    raw: Record<string, unknown>,
): { minLabel?: string; maxLabel?: string } => ({
    ...(isNonEmptyString(raw.minLabel) ? { minLabel: raw.minLabel } : {}),
    ...(isNonEmptyString(raw.maxLabel) ? { maxLabel: raw.maxLabel } : {}),
});

const parseOptions = (options: unknown): string[] | null => {
    if (
        !Array.isArray(options) ||
        options.length === 0 ||
        !options.every(isNonEmptyString)
    ) {
        return null;
    }
    // Options are both the checkbox keys and the answer values, so duplicates
    // couldn't be told apart.
    return new Set(options).size === options.length ? options : null;
};

const parseQuestion = (raw: unknown): SurveyQuestion | null => {
    if (!isPlainObject(raw)) {
        return null;
    }
    if (!isNonEmptyString(raw.id) || !isNonEmptyString(raw.prompt)) {
        return null;
    }
    const base = {
        id: raw.id,
        prompt: raw.prompt,
        required: raw.required === true,
    };
    switch (raw.type) {
        case 'free-text':
            return { ...base, type: 'free-text' };
        case 'rating': {
            const scale = parseRatingScale(raw.scale);
            return scale === null
                ? null
                : {
                      ...base,
                      type: 'rating',
                      scale,
                      ...parseScaleLabels(raw),
                  };
        }
        case 'multi-choice': {
            const options = parseOptions(raw.options);
            return options === null
                ? null
                : { ...base, type: 'multi-choice', options };
        }
        default:
            return null;
    }
};

const parseDefinition = (
    raw: Record<string, unknown>,
): SurveyDefinition | null => {
    if (raw.kind !== SURVEY_KIND || raw.version !== SURVEY_VERSION) {
        return null;
    }
    if (
        !Array.isArray(raw.questions) ||
        raw.questions.length === 0 ||
        raw.questions.length > MAX_QUESTIONS
    ) {
        return null;
    }

    const questions: SurveyQuestion[] = [];
    for (const rawQuestion of raw.questions) {
        const question = parseQuestion(rawQuestion);
        if (question === null) {
            return null;
        }
        questions.push(question);
    }
    // Question ids are the keys of the answers, so duplicates would overwrite each other.
    if (new Set(questions.map(({ id }) => id)).size !== questions.length) {
        return null;
    }

    return {
        title: parseOptionalText(raw.title),
        description: parseOptionalText(raw.description),
        questions,
    };
};

export const parseSurveyDefinition = (
    json: string,
): SurveyDefinition | null => {
    const raw = parseJsonObject(json);
    return raw === undefined ? null : parseDefinition(raw);
};

export const parseSurveyPayload = (
    flagName: string,
    payload: { type: string; value: string } | undefined,
): Survey | null => {
    if (
        !flagName.startsWith(SURVEY_FLAG_PREFIX) ||
        payload?.type !== PayloadType.JSON
    ) {
        return null;
    }

    const raw = parseJsonObject(payload.value);
    if (raw === undefined || !isNonEmptyString(raw.environmentId)) {
        return null;
    }
    const submitBase = parseSubmitBase(raw.submitBase);
    if (submitBase === null) {
        return null;
    }
    const definition = parseDefinition(raw);
    if (definition === null) {
        return null;
    }
    const trigger = isPlainObject(raw.trigger)
        ? parseTrigger(raw.trigger)
        : null;
    if (trigger === null) {
        return null;
    }

    return {
        flagName,
        environmentId: raw.environmentId,
        submitBase,
        ...definition,
        trigger,
    };
};
