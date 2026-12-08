import { beforeEach, describe, expect, test } from 'vitest';
import { formatAddStrategyApiCode } from 'component/feature/FeatureStrategy/FeatureStrategyCreate/FeatureStrategyCreate';
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import { render } from 'utils/testRenderer';
import { Route, Routes } from 'react-router';

import {
    CREATE_FEATURE_STRATEGY,
    UPDATE_FEATURE_ENVIRONMENT_VARIANTS,
    UPDATE_FEATURE_STRATEGY,
} from 'component/providers/AccessProvider/permissions';
import { FeatureStrategyCreate } from './FeatureStrategyCreate.tsx';
import { FLEXIBLE_STRATEGY_STICKINESS_ID } from 'utils/testIds';
import {
    changeProjectSettingsInBackground,
    setupProjectEndpoint,
    setupSegmentsEndpoint,
    setupStrategyEndpoint,
    setupFeaturesEndpoint,
    setupUiConfigEndpoint,
    setupContextEndpoint,
    setupValidateVariantPayloadsEndpoint,
} from './featureStrategyFormTestSetup.ts';
import userEvent from '@testing-library/user-event';

const featureName = 'my-new-feature';
const project = 'default';

const setupComponent = ({ defaultStrategy = true } = {}) => {
    return {
        wrapper: render(
            <Routes>
                <Route
                    path={
                        '/projects/:projectId/features/:featureId/strategies/create'
                    }
                    element={<FeatureStrategyCreate />}
                />
            </Routes>,
            {
                route: `/projects/${project}/features/${featureName}/strategies/create?environmentId=development&strategyName=flexibleRollout&defaultStrategy=${defaultStrategy}`,
                permissions: [
                    {
                        permission: CREATE_FEATURE_STRATEGY,
                        project,
                        environment: 'development',
                    },
                    {
                        permission: UPDATE_FEATURE_STRATEGY,
                        project,
                        environment: 'development',
                    },
                    {
                        permission: UPDATE_FEATURE_ENVIRONMENT_VARIANTS,
                        project,
                        environment: 'development',
                    },
                ],
            },
        ),
        expectedSegmentName: 'test',
        expectedGroupId: 'newGroupId',
        expectedVariantName: 'Blue',
        expectedSliderValue: '50',
        expectedConstraintValue: 'new value',
        expectedMultipleValues: '1234,4141,51515',
    };
};

beforeEach(() => {
    setupProjectEndpoint();
    setupSegmentsEndpoint();
    setupStrategyEndpoint();
    setupFeaturesEndpoint(featureName);
    setupContextEndpoint(['default']);
});

describe('NewFeatureStrategyCreate', () => {
    test('formatAddStrategyApiCode', () => {
        expect(
            formatAddStrategyApiCode(
                'projectId',
                'featureId',
                'environmentId',
                { name: 'flexibleRollout' },
                'unleashUrl',
            ),
        ).toMatchInlineSnapshot(`
          "curl --location --request POST 'unleashUrl/api/admin/projects/projectId/features/featureId/environments/environmentId/strategies' \\
              --header 'Authorization: INSERT_API_KEY' \\
              --header 'Content-Type: application/json' \\
              --data-raw '{
            "name": "flexibleRollout"
          }'"
        `);
    });

    test("starts a new gradual rollout at 100% with the project's default stickiness", async () => {
        setupProjectEndpoint({
            defaultStickiness: 'userId',
            slow: true,
        });
        setupUiConfigEndpoint();
        setupComponent({ defaultStrategy: false });

        const slider = await screen.findByRole('slider', {
            name: /rollout/i,
        });
        expect(slider).toHaveValue('100');
        expect(
            within(
                screen.getByTestId(FLEXIBLE_STRATEGY_STICKINESS_ID),
            ).getByText('userId'),
        ).toBeInTheDocument();
    });

    test('keeps what the user typed when the project settings change in the background', async () => {
        setupUiConfigEndpoint();
        setupComponent({ defaultStrategy: false });
        fireEvent.change(await screen.findByLabelText('groupId'), {
            target: { value: 'typed-group' },
        });

        await changeProjectSettingsInBackground();

        expect(screen.getByLabelText('groupId')).toHaveValue('typed-group');
    });

    test('each failed save selects the next unnamed variant and shows the error on its name field, until every name is filled in', async () => {
        setupUiConfigEndpoint({ singlePageStrategyForm: true });
        setupComponent({ defaultStrategy: false });

        fireEvent.click(
            await screen.findByRole('button', { name: /^Variants/ }),
        );
        fireEvent.click(screen.getByTestId('ADD_STRATEGY_VARIANT_BUTTON'));
        fireEvent.click(screen.getByTestId('ADD_STRATEGY_VARIANT_BUTTON'));

        fireEvent.click(screen.getByText('Save strategy'));

        expect(
            await screen.findByText('Variant name is required.'),
        ).toBeInTheDocument();
        expect(
            screen.getByLabelText(/Variant name/),
            'the first unnamed variant gets selected so its error is visible',
        ).toHaveValue('');
        await waitFor(() => {
            expect(document.activeElement).toBe(
                screen.getByLabelText(/Variant name/),
            );
        });

        fireEvent.change(screen.getByLabelText(/Variant name/), {
            target: { value: 'c' },
        });
        fireEvent.click(screen.getByText('Save strategy'));

        expect(
            await screen.findByText('Variant name is required.'),
        ).toBeInTheDocument();
        expect(
            screen.getByLabelText(/Variant name/),
            'the next unnamed variant gets selected',
        ).toHaveValue('');

        fireEvent.change(screen.getByLabelText(/Variant name/), {
            target: { value: 'd' },
        });
        expect(
            screen.queryByText('Variant name is required.'),
        ).not.toBeInTheDocument();
    });

    test('a variant payload that does not match the flag payload schema blocks saving, selects that variant, focuses its payload, is rechecked while editing, and stops applying once the payload is no longer JSON', async () => {
        setupUiConfigEndpoint({
            singlePageStrategyForm: true,
            payloadSchemas: true,
        });
        setupFeaturesEndpoint(featureName, 'Blue', {
            payloadSchema: {
                type: 'object',
                properties: {
                    cta: { type: 'string', title: 'CTA', default: 'Start' },
                },
            },
        });
        setupValidateVariantPayloadsEndpoint(featureName, [
            {
                variantName: 'Green',
                value: JSON.stringify({ cta: 'Start' }, null, 2),
                error: 'data/cta must be shorter',
            },
        ]);
        setupComponent({ defaultStrategy: false });

        fireEvent.click(
            await screen.findByRole('button', { name: /^Variants/ }),
        );
        for (const variantName of ['Green', 'Blue']) {
            fireEvent.click(screen.getByTestId('ADD_STRATEGY_VARIANT_BUTTON'));
            fireEvent.change(screen.getByLabelText(/Variant name/), {
                target: { value: variantName },
            });
        }
        fireEvent.click(screen.getByText('Save strategy'));

        expect(
            await screen.findByText(
                "The payload does not match the flag's payload schema: data/cta must be shorter",
            ),
        ).toBeInTheDocument();
        const greenTab = screen.getByRole('tab', { name: /Green/ });
        expect(greenTab).toHaveAttribute('data-error');
        expect(greenTab).toHaveAttribute('aria-selected', 'true');
        await waitFor(() =>
            expect(document.activeElement).toBe(
                screen.getByRole('group', { name: 'Value' }),
            ),
        );

        setupValidateVariantPayloadsEndpoint(featureName, [
            {
                variantName: 'Green',
                value: JSON.stringify({ cta: 'Go' }, null, 2),
                error: 'data/cta must be longer',
            },
        ]);
        fireEvent.change(screen.getByLabelText('CTA'), {
            target: { value: 'Go' },
        });

        expect(
            await screen.findByText(
                "The payload does not match the flag's payload schema: data/cta must be longer",
                {},
                { timeout: 2000 },
            ),
        ).toBeInTheDocument();

        fireEvent.mouseDown(
            screen.getByRole('combobox', { name: /Payload type/ }),
        );
        fireEvent.click(screen.getByRole('option', { name: 'string' }));
        fireEvent.blur(screen.getByLabelText('Value'));

        expect(
            screen.queryByText(/does not match the flag's payload schema/),
        ).not.toBeInTheDocument();
    });

    describe('singlePageStrategyForm off (legacy tabbed form)', () => {
        beforeEach(() => {
            setupUiConfigEndpoint();
        });

        test('should navigate tabs', async () => {
            setupComponent();

            const saveButton = await screen.findByText('Save strategy');
            expect(saveButton).not.toBeDisabled();

            const slider = await screen.findByRole('slider', {
                name: /rollout/i,
            });
            expect(slider).toHaveValue('100');

            const targetingEl = screen.getByText('Targeting');
            fireEvent.click(targetingEl);

            const segmentsEl = await screen.findByText('Segments');
            expect(segmentsEl).toBeInTheDocument();

            const variantEl = screen.getByText('Variants');
            fireEvent.click(variantEl);

            const addVariantEl = await screen.findByText('Add variant');
            expect(addVariantEl).toBeInTheDocument();
        });

        test('should change general settings', async () => {
            const { expectedGroupId, expectedSliderValue } = setupComponent();

            const slider = await screen.findByRole('slider', {
                name: /rollout/i,
            });
            const groupIdInput = await screen.findByLabelText('groupId');

            expect(slider).toHaveValue('100');
            expect(groupIdInput).toHaveValue(featureName);

            fireEvent.change(slider, {
                target: { value: expectedSliderValue },
            });
            fireEvent.change(groupIdInput, {
                target: { value: expectedGroupId },
            });

            expect(slider).toHaveValue(expectedSliderValue);
            expect(groupIdInput).toHaveValue(expectedGroupId);
        });

        test('should change targeting settings', async () => {
            const { expectedConstraintValue, expectedSegmentName } =
                setupComponent();

            const targetingEl = await screen.findByText('Targeting');
            fireEvent.click(targetingEl);

            const addConstraintEl = await screen.findByRole('button', {
                name: 'Add constraint',
            });
            await userEvent.click(addConstraintEl);

            const addValueEl = await screen.findByRole('button', {
                name: 'Add values',
            });
            await userEvent.click(addValueEl);

            const inputElement = screen.getByPlaceholderText('Enter value');
            fireEvent.change(inputElement, {
                target: { value: expectedConstraintValue },
            });

            const doneEl = screen.getByText('Add');
            fireEvent.click(doneEl);

            const selectElement =
                screen.getByPlaceholderText('Select segments');
            fireEvent.mouseDown(selectElement);

            const optionElement = await screen.findByText(expectedSegmentName);
            fireEvent.click(optionElement);

            expect(screen.getByText(expectedSegmentName)).toBeInTheDocument();
            expect(
                screen.getByText(expectedConstraintValue),
            ).toBeInTheDocument();
        }, 10000);

        test('should change variants settings', async () => {
            const { expectedVariantName } = setupComponent();

            const variantsEl = await screen.findByText('Variants');
            fireEvent.click(variantsEl);

            const addVariantEl = await screen.findByText('Add variant');
            fireEvent.click(addVariantEl);

            const inputElement = screen.getAllByRole('textbox')[0];
            fireEvent.change(inputElement, {
                target: { value: expectedVariantName },
            });

            expect(screen.getByText(expectedVariantName)).toBeInTheDocument();

            const generalSettingsEl = screen.getByText('General');
            fireEvent.click(generalSettingsEl);

            await waitFor(() => {
                const codeSnippet = document.querySelector('pre')?.innerHTML;
                const variantNameMatches = (
                    codeSnippet!.match(new RegExp(expectedVariantName, 'g')) ||
                    []
                ).length;
                const metaDataMatches = (codeSnippet!.match(/isValid/g) || [])
                    .length;
                expect(variantNameMatches).toBe(1);
                expect(metaDataMatches).toBe(0);
            });
        });

        test('should change variant name after changing tab', async () => {
            const { expectedVariantName } = setupComponent();

            const variantsEl = await screen.findByText('Variants');
            fireEvent.click(variantsEl);

            const addVariantEl = await screen.findByText('Add variant');
            fireEvent.click(addVariantEl);

            const inputElement = screen.getAllByRole('textbox')[0];
            fireEvent.change(inputElement, {
                target: { value: expectedVariantName },
            });

            const targetingEl = await screen.findByText('Targeting');
            fireEvent.click(targetingEl);

            const addConstraintEl = await screen.findByText('Add constraint');
            expect(addConstraintEl).toBeInTheDocument();

            fireEvent.click(variantsEl);
            const inputElement2 = screen.getAllByRole('textbox')[0];

            expect(inputElement2).not.toBeDisabled();
        });

        test('should remove empty variants when changing tabs', async () => {
            setupComponent();

            const variantsEl = await screen.findByText('Variants');
            fireEvent.click(variantsEl);

            const addVariantEl = await screen.findByText('Add variant');
            fireEvent.click(addVariantEl);

            const variants = screen.queryAllByTestId('VARIANT');
            expect(variants.length).toBe(1);

            const targetingEl = await screen.findByText('Targeting');
            fireEvent.click(targetingEl);

            const addConstraintEl = await screen.findByText('Add constraint');
            expect(addConstraintEl).toBeInTheDocument();

            fireEvent.click(variantsEl);

            const variants2 = screen.queryAllByTestId('VARIANT');
            expect(variants2.length).toBe(0);
        });

        test('Should remove constraint when no valid values are set and moving between tabs', async () => {
            setupComponent();

            const targetingEl = await screen.findByText('Targeting');
            fireEvent.click(targetingEl);

            const addConstraintEl = await screen.findByText('Add constraint');
            fireEvent.click(addConstraintEl);

            const variantsEl = screen.getByText('Variants');
            fireEvent.click(variantsEl);
            fireEvent.click(targetingEl);

            const seconAddConstraintEl =
                await screen.findByText('Add constraint');

            expect(seconAddConstraintEl).toBeInTheDocument();
            expect(screen.queryByText('appName')).not.toBeInTheDocument();
        });
    });
});
