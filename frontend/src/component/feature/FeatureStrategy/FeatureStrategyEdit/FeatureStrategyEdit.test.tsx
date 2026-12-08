import { beforeEach, describe, expect, it } from 'vitest';
import { formatUpdateStrategyApiCode } from 'component/feature/FeatureStrategy/FeatureStrategyEdit/FeatureStrategyEdit';
import type { IFeatureStrategy, IStrategy } from 'interfaces/strategy';
import { screen, waitFor, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { render } from 'utils/testRenderer';
import { Route, Routes } from 'react-router';
import { SWRConfig, type Middleware } from 'swr';

import {
    CREATE_FEATURE_STRATEGY,
    UPDATE_FEATURE_ENVIRONMENT_VARIANTS,
    UPDATE_FEATURE_STRATEGY,
} from 'component/providers/AccessProvider/permissions';
import { FeatureStrategyEdit } from './FeatureStrategyEdit.tsx';
import { ModalCloseGuardProvider } from 'component/common/SidebarModal/ModalCloseGuard';
import { FLEXIBLE_STRATEGY_STICKINESS_ID } from 'utils/testIds';
import {
    changeProjectSettingsInBackground,
    setupFeaturesEndpointWithBrokenStrategy,
    setupContextEndpoint,
    setupFeaturesEndpoint,
    setupFeaturesEndpointWithMilestoneStrategy,
    setupProjectEndpoint,
    setupSegmentsEndpoint,
    setupStrategyEndpoint,
    setupUiConfigEndpoint,
} from '../FeatureStrategyCreate/featureStrategyFormTestSetup.ts';

const featureName = 'my-new-feature';
const variantName = 'Blue';
const project = 'default';

const pollEveryFiveMs: Middleware = (useSWRNext) => (key, fetcher, config) =>
    useSWRNext(key, fetcher, {
        ...config,
        refreshInterval: config.refreshInterval ? 5 : 0,
    });

const setupComponent = () => {
    return {
        wrapper: render(
            <SWRConfig value={{ use: [pollEveryFiveMs] }}>
                <Routes>
                    <Route
                        path={
                            '/projects/:projectId/features/:featureId/strategies/edit'
                        }
                        element={
                            <ModalCloseGuardProvider>
                                <FeatureStrategyEdit />
                            </ModalCloseGuardProvider>
                        }
                    />
                </Routes>
            </SWRConfig>,
            {
                route: `/projects/${project}/features/${featureName}/strategies/edit?environmentId=development&strategyId=1`,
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
        expectedGroupId: 'newGroupId',
        expectedVariantName: variantName,
        expectedSliderValue: '75',
    };
};

beforeEach(() => {
    setupProjectEndpoint();
    setupSegmentsEndpoint();
    setupStrategyEndpoint();
    setupFeaturesEndpoint(featureName, variantName);
    setupContextEndpoint(['default']);
});

describe('NewFeatureStrategyEdit', () => {
    it('formatUpdateStrategyApiCode', () => {
        const strategy: IFeatureStrategy = {
            id: 'a',
            name: 'b',
            parameters: {
                c: '1',
                b: '2',
                a: '3',
            },
            constraints: [],
        };

        const strategyDefinition: IStrategy = {
            name: 'c',
            displayName: 'd',
            description: 'e',
            editable: false,
            deprecated: false,
            parameters: [
                { name: 'a', description: '', type: '', required: false },
                { name: 'b', description: '', type: '', required: false },
                { name: 'c', description: '', type: '', required: false },
            ],
        };

        expect(
            formatUpdateStrategyApiCode({
                projectId: 'projectId',
                featureId: 'featureId',
                environmentId: 'environmentId',
                strategyId: 'strategyId',
                strategy,
                strategyDefinition,
                unleashUrl: 'unleashUrl',
            }),
        ).toMatchInlineSnapshot(`
      "curl --location --request PUT 'unleashUrl/api/admin/projects/projectId/features/featureId/environments/environmentId/strategies/strategyId' \\
          --header 'Authorization: INSERT_API_KEY' \\
          --header 'Content-Type: application/json' \\
          --data-raw '{
        "id": "a",
        "name": "b",
        "parameters": {
          "a": "3",
          "b": "2",
          "c": "1"
        },
        "constraints": []
      }'"
    `);
    });

    describe('stale data check', () => {
        beforeEach(() => {
            setupUiConfigEndpoint();
        });

        it('shows only the edited strategy in the stale data dialog, not the rest of the flag', async () => {
            setupComponent();
            await screen.findByText('Gradual rollout');

            setupFeaturesEndpoint(featureName, variantName, {
                rollout: '75',
                description: 'changed elsewhere on the flag',
            });

            await screen.findByText('Your data is stale');
            expect(screen.getByText(/rollout: "75"/)).toBeInTheDocument();
            expect(
                screen.queryByText(/changed elsewhere on the flag/),
            ).not.toBeInTheDocument();
        });

        it('warns about a concurrent edit of a milestone strategy', async () => {
            setupFeaturesEndpointWithMilestoneStrategy(featureName, '50');
            setupComponent();
            await screen.findByText('Gradual rollout');

            setupFeaturesEndpointWithMilestoneStrategy(featureName, '75');

            await screen.findByText('Your data is stale');
            expect(screen.getByText(/rollout: "75"/)).toBeInTheDocument();
        });
    });

    it('keeps the names of existing variants read-only', async () => {
        setupUiConfigEndpoint({ singlePageStrategyForm: true });
        setupComponent();

        fireEvent.click(
            await screen.findByRole('button', { name: /^Variants/ }),
        );

        const variantNameInput = await screen.findByLabelText(/Variant name/);
        expect(variantNameInput).toHaveValue(variantName);
        expect(variantNameInput).toBeDisabled();
    });

    it('a loaded strategy has no unsaved changes until it is edited, incomplete constraints aside', async () => {
        setupUiConfigEndpoint({ singlePageStrategyForm: true });
        setupFeaturesEndpointWithBrokenStrategy(featureName);
        setupComponent();
        const leaveTab = () =>
            window.dispatchEvent(
                new Event('beforeunload', { cancelable: true }),
            );

        const slider = await screen.findByRole('slider', { name: /rollout/i });
        expect(leaveTab()).toBe(true);

        fireEvent.click(
            screen.getByRole('radio', { name: /A subset of users/ }),
        );
        await userEvent.click(
            await screen.findByRole('button', { name: 'Add constraint' }),
        );
        await userEvent.click(
            await screen.findByRole('option', { name: /appName/ }),
        );
        expect(leaveTab()).toBe(true);

        fireEvent.change(slider, { target: { value: '75' } });
        await waitFor(() => expect(leaveTab()).toBe(false));
    });

    describe('singlePageStrategyForm off (legacy tabbed form)', () => {
        beforeEach(() => {
            setupUiConfigEndpoint();
        });

        it.skip('should change general settings', async () => {
            const { expectedGroupId, expectedSliderValue } = setupComponent();

            await waitFor(() => {
                expect(screen.getByText('Gradual rollout')).toBeInTheDocument();
            });

            const slider = await screen.findByRole('slider', {
                name: /rollout/i,
            });
            const groupIdInput = await screen.findByLabelText('groupId');

            expect(slider).toHaveValue('50');
            expect(groupIdInput).toHaveValue(featureName);
            const defaultStickiness = await screen.findByText('default');
            fireEvent.click(defaultStickiness);
            const randomStickiness = await screen.findByText('random');
            fireEvent.click(randomStickiness);

            fireEvent.change(slider, {
                target: { value: expectedSliderValue },
            });
            fireEvent.change(groupIdInput, {
                target: { value: expectedGroupId },
            });

            expect(slider).toHaveValue(expectedSliderValue);
            expect(groupIdInput).toHaveValue(expectedGroupId);

            await waitFor(() => {
                const codeSnippet = document.querySelector('pre')?.innerHTML;
                const count = (codeSnippet!.match(/random/g) || []).length;
                // strategy stickiness and variant stickiness
                expect(count).toBe(2);
            });
        });

        it('closes the stale data dialog on dismiss', async () => {
            setupComponent();
            await screen.findByText('Gradual rollout');

            setupFeaturesEndpointWithBrokenStrategy(featureName);
            await screen.findByText('Your data is stale');
            fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));

            await waitFor(() =>
                expect(
                    screen.queryByText('Your data is stale'),
                ).not.toBeInTheDocument(),
            );
        });

        it("should auto-correct missing strategy params with the project's defaults without overwriting existing params", async () => {
            setupProjectEndpoint({
                defaultStickiness: 'userId',
                slow: true,
            });
            setupFeaturesEndpointWithBrokenStrategy(featureName);

            render(
                <Routes>
                    <Route
                        path={
                            '/projects/:projectId/features/:featureId/strategies/edit'
                        }
                        element={<FeatureStrategyEdit />}
                    />
                </Routes>,
                {
                    route: `/projects/${project}/features/${featureName}/strategies/edit?environmentId=development&strategyId=1`,
                    permissions: [
                        {
                            permission: UPDATE_FEATURE_STRATEGY,
                            project,
                            environment: 'development',
                        },
                    ],
                },
            );

            await waitFor(() => {
                expect(screen.getByText('Gradual rollout')).toBeInTheDocument();
            });

            const slider = await screen.findByRole('slider', {
                name: /rollout/i,
            });
            expect(slider).toHaveValue('66');

            const groupIdInput = await screen.findByLabelText('groupId');
            expect(groupIdInput).toHaveValue(featureName);

            const stickinessSelect = screen.getByTestId(
                FLEXIBLE_STRATEGY_STICKINESS_ID,
            );
            expect(
                within(stickinessSelect).getByText('userId'),
            ).toBeInTheDocument();
        });

        it('keeps what the user typed when the project settings change in the background', async () => {
            setupFeaturesEndpointWithBrokenStrategy(featureName);
            setupComponent();
            fireEvent.change(await screen.findByLabelText('groupId'), {
                target: { value: 'typed-group' },
            });

            await changeProjectSettingsInBackground();

            expect(screen.getByLabelText('groupId')).toHaveValue('typed-group');
        });

        it('should not change variant names', async () => {
            const { expectedVariantName } = setupComponent();

            await waitFor(() => {
                expect(screen.getByText('Gradual rollout')).toBeInTheDocument();
            });

            const variantsEl = screen.getByText('Variants');
            fireEvent.click(variantsEl);

            expect(screen.getByText(expectedVariantName)).toBeInTheDocument();

            const inputElement = screen.getAllByRole('textbox')[0];
            expect(inputElement).toBeDisabled();
        });
    });
});
