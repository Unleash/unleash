import { useCallback, useEffect, useMemo, useState } from 'react';
import { Box, Button, styled, Typography, useTheme } from '@mui/material';
import { useEventTracker } from 'hooks/useEventTracker.ts';
import {
    computeEvaluations,
    type IntroFlagConfig,
    type IntroUser,
    type IntroVariant,
    generateIntroUsers,
    summarize,
} from './introModel.js';
import { IntroUserGrid } from './IntroUserGrid.tsx';
import { IntroFlagView } from './IntroFlagView.tsx';
import { IntroSuccess } from './IntroSuccess.tsx';
import { Stepper } from 'component/common/Stepper/Stepper';
import { HintBadge, useIdleHint } from './introHints.tsx';

const USER_COUNT = 20;
const FLAG_NAME = 'my-feature';

const VARIANT_POOL = [
    {
        name: 'A',
        label: 'Keyword search',
        placeholder: 'Search by keyword',
    },
    { name: 'B', label: 'Ask anything', placeholder: 'Ask any question' },
    {
        name: 'C',
        label: 'Quick find',
        placeholder: 'Find products, docs, or people',
    },
    {
        name: 'D',
        label: 'Guided search',
        placeholder: 'What would you like to find?',
    },
];

const evenWeights = (count: number): number[] =>
    Array.from(
        { length: count },
        (_, index) => Math.floor(100 / count) + (index < 100 % count ? 1 : 0),
    );

const makeVariants = (names: string[], palette: string[]): IntroVariant[] => {
    const weights = evenWeights(names.length);
    return names.map((name, index) => {
        const pooled = VARIANT_POOL.find((variant) => variant.name === name);
        const color = palette[index % palette.length];
        return {
            name,
            weight: weights[index],
            payload: pooled
                ? `{ "placeholder": "${pooled.placeholder}", "accent": "${color}" }`
                : undefined,
            color,
            label: pooled?.label,
            placeholder: pooled?.placeholder,
        };
    });
};

type TopicKey = 'rollout' | 'target' | 'variants';

interface ITopic {
    key: TopicKey;
    stepLabel: string;
    title: string;
    body: string;
}

type EngagementKey = 'target' | 'variants';

const TOPICS: ITopic[] = [
    {
        key: 'rollout',
        stepLabel: 'Rollout',
        title: 'Start by toggling the flag in production',
        body: 'When you have toggled a flag on, you can decide how many will see the feature by dragging the rollout slider.',
    },
    {
        key: 'target',
        stepLabel: 'Targeting',
        title: 'Target who can see your feature',
        body: 'Use constraints to narrow down who can see your feature. Experiment with the controls below.',
    },
    {
        key: 'variants',
        stepLabel: 'Experiments',
        title: 'Run experiments',
        body: 'Add variants to run experiments where each user gets one version, and you control how traffic is split between them.',
    },
];

const StyledPanel = styled(Box)(({ theme }) => ({
    height: '100%',
    display: 'grid',
    gridTemplateColumns: 'minmax(360px, 2fr) minmax(560px, 3fr)',
    background: theme.palette.background.paper,
    [theme.breakpoints.down('md')]: {
        gridTemplateColumns: '1fr',
        height: 'auto',
    },
}));

const StyledLeft = styled(Box)(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    minHeight: 0,
    background: theme.palette.background.paper,
    borderRight: `1px solid ${theme.palette.divider}`,
    [theme.breakpoints.down('md')]: {
        borderRight: 'none',
        borderBottom: `1px solid ${theme.palette.divider}`,
    },
}));

const StyledHeader = styled(Box)(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(3),
    padding: theme.spacing(4, 4, 2),
    flexShrink: 0,
}));

const StyledScroll = styled(Box)(({ theme }) => ({
    flex: 1,
    minHeight: 0,
    overflowY: 'auto',
    overflowX: 'hidden',
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(2),
    padding: theme.spacing(0, 3, 2, 4),
    [theme.breakpoints.down('md')]: {
        flex: 'unset',
        minHeight: 'auto',
        overflow: 'visible',
        padding: theme.spacing(0, 4, 2),
    },
}));

const StyledRight = styled(Box)(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    minHeight: 0,
    padding: theme.spacing(4),
    gap: theme.spacing(2),
    background: theme.palette.background.elevation1,
    overflow: 'hidden',
    [theme.breakpoints.down('md')]: {
        overflow: 'visible',
    },
}));

const StyledTitle = styled('h1')(({ theme }) => ({
    margin: 0,
    fontSize: theme.typography.h1.fontSize,
}));

const StyledFooter = styled(Box)(({ theme }) => ({
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: theme.spacing(1.5),
    flexShrink: 0,
    padding: theme.spacing(1.5, 3, 1.5, 4),
    borderTop: `1px solid ${theme.palette.divider}`,
}));

const StyledAudienceHeader = styled(Box)(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(0.5),
    flexShrink: 0,
}));

const StyledAudienceTitle = styled(Typography)(({ theme }) => ({
    fontSize: theme.typography.body1.fontSize,
    fontWeight: theme.typography.fontWeightBold,
    color: theme.palette.text.primary,
}));

const StyledAudienceHint = styled(Typography)(({ theme }) => ({
    fontSize: theme.fontSizes.smallBody,
    color: theme.palette.text.secondary,
}));

const StyledStatValue = styled('span')({
    fontVariantNumeric: 'tabular-nums',
});

interface IIntroProps {
    onComplete: () => void;
    /** Fires when the user reaches the end of the tour (after the last topic), not on Skip or backdrop close. The success screen that follows is optional. */
    onFinish?: () => void;
}

// Unleash Intro
export const Intro = ({ onComplete, onFinish }: IIntroProps) => {
    const { trackEvent } = useEventTracker();
    const theme = useTheme();
    const variantPalette = [
        theme.palette.primary.main,
        // A golden yellow (rather than orange) so it stays distinct from the
        // pink/red variant accent.
        theme.palette.charts.series[1],
        theme.palette.success.main,
        theme.palette.charts.C1,
    ];
    const users = useMemo(() => generateIntroUsers(USER_COUNT), []);

    const [topicIndex, setTopicIndex] = useState(0);
    const [finished, setFinished] = useState(false);
    const [selectedId, setSelectedId] = useState<string | undefined>();
    const [engaged, setEngaged] = useState<
        Partial<Record<EngagementKey, boolean>>
    >({});
    const markEngaged = useCallback((key: EngagementKey) => {
        setEngaged((current) =>
            current[key] ? current : { ...current, [key]: true },
        );
    }, []);
    const [config, setConfig] = useState<IntroFlagConfig>(() => ({
        flagName: FLAG_NAME,
        environmentEnabled: false,
        rollout: 50,
        targetCountryCodes: [],
        targetPlans: [],
        variantsEnabled: false,
        variants: makeVariants(['A', 'B'], variantPalette),
    }));

    const topic = TOPICS[topicIndex];

    const isRolloutStep = topic.key === 'rollout';
    const isTargetStep = topic.key === 'target';
    const isVariantsStep = topic.key === 'variants';
    const [hintToggle] = useIdleHint(
        isRolloutStep && !config.environmentEnabled,
    );
    const [hintNext, bumpNextHint] = useIdleHint(
        isRolloutStep && config.environmentEnabled,
    );
    const [hintConstraints] = useIdleHint(isTargetStep && !engaged.target);
    const [hintVariants] = useIdleHint(isVariantsStep && !engaged.variants);

    const evaluations = useMemo(
        () => computeEvaluations(users, config),
        [users, config],
    );
    const stats = useMemo(
        () => summarize(users, evaluations),
        [users, evaluations],
    );

    useEffect(() => {
        trackEvent('quick-tour-demo', { props: { eventType: 'start' } });
    }, [trackEvent]);

    const selectedUser = users.find((user) => user.id === selectedId);
    const selectedEvaluation = selectedUser
        ? evaluations[users.indexOf(selectedUser)]
        : undefined;

    const applyTopicPreset = (index: number) => {
        const key = TOPICS[index].key;
        setConfig((current) => {
            if (key === 'rollout') {
                return {
                    ...current,
                    environmentEnabled: false,
                    rollout: 50,
                    targetCountryCodes: [],
                    targetPlans: [],
                    variantsEnabled: false,
                };
            }
            if (key === 'target') {
                return {
                    ...current,
                    environmentEnabled: true,
                    rollout: 100,
                    targetCountryCodes: ['NO', 'US'],
                    targetPlans: ['pro', 'enterprise'],
                    variantsEnabled: false,
                };
            }
            return {
                ...current,
                environmentEnabled: true,
                rollout: 100,
                targetCountryCodes: [],
                targetPlans: [],
                variantsEnabled: true,
                variants: makeVariants(['A', 'B'], variantPalette),
            };
        });
    };

    const goToTopic = (index: number) => {
        setTopicIndex(index);
        applyTopicPreset(index);
        setSelectedId(undefined);
        setEngaged({});
        trackEvent('quick-tour-demo', {
            props: { eventType: 'topic', topic: TOPICS[index].key },
        });
    };

    const handleNext = () => {
        if (topicIndex < TOPICS.length - 1) {
            goToTopic(topicIndex + 1);
        } else {
            setFinished(true);
            onFinish?.();
            trackEvent('quick-tour-demo', { props: { eventType: 'finish' } });
        }
    };

    const setEnvironmentEnabled = (enabled: boolean) => {
        setConfig((current) => ({
            ...current,
            environmentEnabled: enabled,
        }));
    };

    const setRollout = (value: number) => {
        setConfig((current) => ({ ...current, rollout: value }));
    };

    const toggleCountry = (code: string) => {
        setConfig((current) => ({
            ...current,
            targetCountryCodes: current.targetCountryCodes.includes(code)
                ? current.targetCountryCodes.filter((item) => item !== code)
                : [...current.targetCountryCodes, code],
        }));
    };

    const togglePlan = (plan: IntroUser['plan']) => {
        setConfig((current) => ({
            ...current,
            targetPlans: current.targetPlans?.includes(plan)
                ? current.targetPlans.filter((item) => item !== plan)
                : [...(current.targetPlans ?? []), plan],
        }));
    };

    const addVariant = () => {
        setConfig((current) => {
            const used = current.variants.map((variant) => variant.name);
            const nextName = VARIANT_POOL.find(
                (variant) => !used.includes(variant.name),
            )?.name;
            if (!nextName) return current;
            return {
                ...current,
                variants: makeVariants([...used, nextName], variantPalette),
            };
        });
    };

    const setVariantWeights = (weights: number[]) => {
        setConfig((current) => ({
            ...current,
            variants: current.variants.map((variant, index) => ({
                ...variant,
                weight: weights[index] ?? variant.weight,
            })),
        }));
    };

    const handleRolloutChange = (value: number) => {
        setRollout(value);
        bumpNextHint();
    };
    const handleToggleCountry = (code: string) => {
        toggleCountry(code);
        markEngaged('target');
    };
    const handleTogglePlan = (plan: IntroUser['plan']) => {
        togglePlan(plan);
        markEngaged('target');
    };
    const handleAddVariant = () => {
        addVariant();
        markEngaged('variants');
    };
    const handleWeightsChange = (weights: number[]) => {
        setVariantWeights(weights);
        markEngaged('variants');
    };

    if (finished) {
        return (
            <IntroSuccess
                onComplete={onComplete}
                onReplay={() => {
                    setFinished(false);
                    goToTopic(0);
                }}
            />
        );
    }

    return (
        <StyledPanel>
            <StyledLeft>
                <StyledHeader>
                    <Stepper
                        steps={TOPICS.map((item, index) => ({
                            label: item.stepLabel,
                            clickable: index <= topicIndex,
                        }))}
                        activeIndex={topicIndex}
                        onStepClick={goToTopic}
                    />
                    <StyledTitle>{topic.title}</StyledTitle>
                </StyledHeader>

                <StyledScroll>
                    <Typography
                        color='textSecondary'
                        sx={{
                            display: '-webkit-box',
                            minHeight: '4.5em',
                            maxHeight: '4.5em',
                            overflow: 'hidden',
                            lineHeight: 1.5,
                            WebkitBoxOrient: 'vertical',
                            WebkitLineClamp: 3,
                        }}
                    >
                        {topic.body}
                    </Typography>

                    <IntroFlagView
                        config={config}
                        showConstraints={topic.key !== 'rollout'}
                        showVariants={topic.key === 'variants'}
                        selectedVariant={selectedEvaluation?.variant}
                        onEnvironmentChange={setEnvironmentEnabled}
                        onRolloutChange={handleRolloutChange}
                        onToggleCountry={handleToggleCountry}
                        onTogglePlan={handleTogglePlan}
                        onAddVariant={handleAddVariant}
                        onWeightsChange={handleWeightsChange}
                        highlightEnvironment={hintToggle}
                        highlightConstraints={hintConstraints}
                        highlightVariants={hintVariants}
                    />
                </StyledScroll>

                <StyledFooter>
                    <Box sx={{ flexGrow: 1 }} />
                    {topicIndex > 0 ? (
                        <Button
                            variant='outlined'
                            onClick={() => goToTopic(topicIndex - 1)}
                        >
                            Back
                        </Button>
                    ) : null}
                    <Box sx={{ position: 'relative', display: 'inline-flex' }}>
                        <Button
                            variant='contained'
                            onClick={handleNext}
                            data-testid='QUICK_TOUR_INTRO_NEXT_BUTTON'
                        >
                            {topicIndex < TOPICS.length - 1 ? 'Next' : 'Finish'}
                        </Button>
                        <HintBadge
                            active={hintNext}
                            title='Click Next to continue'
                            placement='top'
                            sx={{ top: -6, right: -6 }}
                        />
                    </Box>
                </StyledFooter>
            </StyledLeft>

            <StyledRight>
                <StyledAudienceHeader>
                    <StyledAudienceTitle>
                        <StyledStatValue data-testid='QUICK_TOUR_INTRO_ENABLED_COUNT'>
                            {stats.enabled}
                        </StyledStatValue>{' '}
                        of {stats.total} users see my-feature
                    </StyledAudienceTitle>
                    <StyledAudienceHint>
                        Click any user for details.
                    </StyledAudienceHint>
                </StyledAudienceHeader>
                <IntroUserGrid
                    users={users}
                    evaluations={evaluations}
                    mode={topic.key}
                    variants={config.variants}
                    environmentEnabled={config.environmentEnabled}
                    rollout={config.rollout}
                    targeting={{
                        targetCountryCodes: config.targetCountryCodes,
                        targetPlans: config.targetPlans,
                    }}
                    selectedId={selectedId}
                    onSelect={(user: IntroUser | undefined) => {
                        setSelectedId(user?.id);
                    }}
                />
            </StyledRight>
        </StyledPanel>
    );
};
