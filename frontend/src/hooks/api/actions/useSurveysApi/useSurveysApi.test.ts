import { describe, expect, it } from 'vitest';
import type { CreateFeatureStrategySchema } from 'openapi';
import { renderHook } from '@testing-library/react';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import { useSurveysApi } from './useSurveysApi.ts';

const server = testServerSetup();

const flagPath = '/api/admin/projects/default/features/survey-onboarding';
const surveyJson = '{"kind":"unleash-survey"}';
const submitBase = 'https://hosted.example.com/hosted';

const setupApi = ({
    failingEnvironment,
}: {
    failingEnvironment?: 'development' | 'production';
}) => {
    const createFlag = testServerRoute(
        server,
        '/api/admin/projects/default/features',
        {},
        'post',
    );
    testServerRoute(
        server,
        '/api/admin/tag-types/__internal__',
        {},
        'get',
        404,
    );
    const createTagType = testServerRoute(
        server,
        '/api/admin/tag-types',
        {},
        'post',
    );
    const updateTags = testServerRoute(
        server,
        '/api/admin/features/survey-onboarding/tags',
        {},
        'put',
    );
    testServerRoute(server, flagPath, {
        environments: [{ name: 'development' }, { name: 'production' }],
    });
    const strategies = ['development', 'production'].map((environment) =>
        testServerRoute(
            server,
            `${flagPath}/environments/${environment}/strategies`,
            {},
            'post',
            environment === failingEnvironment ? 500 : 200,
        ),
    );
    return { createFlag, createTagType, updateTags, strategies };
};

const createSurvey = () => {
    const { result } = renderHook(() => useSurveysApi());
    return result.current.createSurvey(
        'default',
        'survey-onboarding',
        surveyJson,
        submitBase,
    );
};

describe('useSurveysApi', () => {
    it('creates a tagged flag with the survey variant, marked with its environment and submit base, in every environment', async () => {
        const api = setupApi({});

        const result = await createSurvey();

        expect(result).toEqual({
            tag: 'added',
            strategies: 'added',
        });
        expect(api.createFlag.requests).toEqual([
            { name: 'survey-onboarding', type: 'experiment' },
        ]);
        expect(api.createTagType.requests).toMatchObject([
            {
                name: '__internal__',
                description: 'Reserved for Unleash internal use',
            },
        ]);
        expect(api.updateTags.requests).toEqual([
            {
                addedTags: [{ type: '__internal__', value: 'survey' }],
                removedTags: [],
            },
        ]);
        for (const [environment, strategy] of [
            ['development', api.strategies[0]],
            ['production', api.strategies[1]],
        ] as const) {
            expect(strategy.requests).toMatchObject([
                {
                    name: 'flexibleRollout',
                    parameters: {
                        rollout: '100',
                        groupId: 'survey-onboarding',
                    },
                    variants: [
                        {
                            name: 'survey',
                            weight: 1000,
                            payload: { type: 'json' },
                        },
                    ],
                },
            ]);
            const [request] =
                strategy.requests as CreateFeatureStrategySchema[];
            expect(
                JSON.parse(request.variants?.[0].payload?.value ?? ''),
            ).toEqual({
                kind: 'unleash-survey',
                environmentId: environment,
                submitBase,
            });
        }
    });

    it('reuses an existing __internal__ tag type', async () => {
        const api = setupApi({});
        testServerRoute(server, '/api/admin/tag-types/__internal__', {
            tagType: { name: '__internal__' },
        });

        await createSurvey();

        expect(api.createTagType.requests).toHaveLength(0);
        expect(api.updateTags.requests).toHaveLength(1);
    });

    it('leaves the tag out when the tag type cannot be checked', async () => {
        const api = setupApi({});
        testServerRoute(
            server,
            '/api/admin/tag-types/__internal__',
            {},
            'get',
            500,
        );

        const result = await createSurvey();

        expect(result.tag).toBe('failed');
        expect(api.createTagType.requests).toHaveLength(0);
    });

    it('reports the strategies as failed when an environment rejects the survey', async () => {
        setupApi({ failingEnvironment: 'development' });

        const result = await createSurvey();

        expect(result.strategies).toBe('failed');
    });

    it('reports the strategies as failed when the flag cannot be read back', async () => {
        setupApi({});
        testServerRoute(server, flagPath, {}, 'get', 500);

        const result = await createSurvey();

        expect(result.strategies).toBe('failed');
    });

    it('throws when the flag cannot be created', async () => {
        const api = setupApi({});
        testServerRoute(
            server,
            '/api/admin/projects/default/features',
            {},
            'post',
            409,
        );

        await expect(createSurvey()).rejects.toThrow();
        expect(api.updateTags.requests).toHaveLength(0);
    });
});
