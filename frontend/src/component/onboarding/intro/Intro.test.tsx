import { vi, expect, test } from 'vitest';
import { render } from 'utils/testRenderer';
import { screen, fireEvent, act, within } from '@testing-library/react';
import { Intro } from './Intro.tsx';
import { generateIntroUsers } from './introModel.ts';

const next = () =>
    fireEvent.click(screen.getByTestId('QUICK_TOUR_INTRO_NEXT_BUTTON'));

const renderIntro = ({
    onComplete = vi.fn(),
    onFinish,
}: {
    onComplete?: () => void;
    onFinish?: () => void;
} = {}) => render(<Intro onComplete={onComplete} onFinish={onFinish} />);

test('starts with a gradual my-feature rollout and context cards', () => {
    renderIntro();

    expect(
        screen.getByText('Start by toggling the flag in production'),
    ).toBeInTheDocument();
    expect(
        screen.getByText(/of 20 users see my-feature/),
    ).not.toHaveTextContent('%');
    expect(screen.getByText('Click any user for details.')).toBeInTheDocument();
    expect(screen.queryByText('Controlled release')).not.toBeInTheDocument();
    expect(screen.queryByText('Release')).not.toBeInTheDocument();
    expect(
        screen.getByTestId('QUICK_TOUR_INTRO_USER_GRID'),
    ).toBeInTheDocument();
    expect(
        screen
            .getAllByTestId('QUICK_TOUR_INTRO_USER_STATUS')
            .every(
                (preview) =>
                    preview.getAttribute('data-experience') === 'classic',
            ),
    ).toBe(true);

    const grid = screen.getByTestId('QUICK_TOUR_INTRO_USER_GRID');
    fireEvent.click(within(grid).getAllByRole('button')[0]);
    const popover = screen.getByTestId('QUICK_TOUR_INTRO_POPOVER');
    expect(popover).toHaveStyle({ overflowY: 'auto' });
    expect(screen.getByText('Feature disabled')).toBeInTheDocument();
    expect(screen.getByText('Context')).toBeInTheDocument();
    expect(
        screen.getByText(
            /Ada doesn't see my-feature because production is disabled/,
        ),
    ).toBeInTheDocument();

    fireEvent.click(
        screen.getByRole('switch', {
            name: 'Toggle my-feature in production',
        }),
    );
    fireEvent.change(screen.getByRole('slider', { name: 'Rollout %' }), {
        target: { value: '100' },
    });
    expect(screen.getByText('Feature enabled')).toBeInTheDocument();
    expect(
        screen
            .getAllByTestId('QUICK_TOUR_INTRO_USER_STATUS')
            .every(
                (preview) =>
                    preview.getAttribute('data-experience') === 'smart',
            ),
    ).toBe(true);
    expect(
        screen.getByText(
            /Ada sees my-feature because the 100% rollout covers buckets 1–100 \(theirs is \d+\)/,
        ),
    ).toBeInTheDocument();
});

test('closes the user preview when moving to the next step', () => {
    renderIntro();

    const grid = screen.getByTestId('QUICK_TOUR_INTRO_USER_GRID');
    fireEvent.click(within(grid).getAllByRole('button')[0]);
    expect(screen.getByTestId('QUICK_TOUR_INTRO_POPOVER')).toBeInTheDocument();

    next();

    expect(
        screen.queryByTestId('QUICK_TOUR_INTRO_POPOVER'),
    ).not.toBeInTheDocument();
});

test('explains gradual rollout using the Unleash documentation', async () => {
    renderIntro();

    fireEvent.mouseOver(screen.getByLabelText('Help'));
    expect(
        await screen.findByText(/Release a feature to a percentage/),
    ).toBeInTheDocument();
    expect(
        screen.getByRole('link', {
            name: 'Read more in the documentation',
        }),
    ).toHaveAttribute(
        'href',
        'https://docs.getunleash.io/guides/gradual-rollout',
    );
});

test('walks through the tour to the success screen', () => {
    renderIntro();

    const stepper = screen.getByTestId('STEPPER');
    expect(within(stepper).getByText('Rollout')).toBeInTheDocument();
    expect(within(stepper).getByText('Targeting')).toBeInTheDocument();
    expect(within(stepper).getByText('Experiments')).toBeInTheDocument();

    next();
    expect(
        screen.getByText('Target who can see your feature'),
    ).toBeInTheDocument();

    next();
    expect(screen.getByText('Run experiments')).toBeInTheDocument();
    expect(
        screen.getByTestId('QUICK_TOUR_INTRO_NEXT_BUTTON'),
    ).toHaveTextContent('Finish');

    next();
    expect(screen.getByTestId('QUICK_TOUR_INTRO_SHOWCASE')).toBeInTheDocument();
    expect(screen.getByText('Tour complete!')).toBeInTheDocument();
});

test('navigates back to a completed step from the stepper', () => {
    renderIntro();
    next();
    next();
    expect(screen.getByText('Run experiments')).toBeInTheDocument();

    const stepper = screen.getByTestId('STEPPER');
    fireEvent.click(within(stepper).getByText('Rollout'));
    expect(
        screen.getByText('Start by toggling the flag in production'),
    ).toBeInTheDocument();
});

test('marks the tour finished on reaching the success screen and closes it on Finish', () => {
    const onComplete = vi.fn();
    const onFinish = vi.fn();
    renderIntro({ onComplete, onFinish });

    next();
    next();
    expect(onFinish).not.toHaveBeenCalled();
    next();
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onComplete).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('QUICK_TOUR_INTRO_FINISH_BUTTON'));
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledTimes(1);
});

test('targets with product-like country and plan constraints', () => {
    renderIntro();
    next();

    expect(screen.getByText('Country')).toBeInTheDocument();
    expect(screen.getByText('Plan')).toBeInTheDocument();
    expect(screen.queryByText('Device')).not.toBeInTheDocument();
    const norwayConstraint = screen.getByRole('button', { name: 'Norway' });
    expect(norwayConstraint).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(norwayConstraint);
    expect(norwayConstraint).toHaveAttribute('aria-pressed', 'false');
    expect(
        screen.getByRole('button', { name: 'Enterprise' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('is one of').length).toBeGreaterThanOrEqual(2);
});

test('explains targeting from the matching context values', () => {
    renderIntro();
    next();

    const grid = screen.getByTestId('QUICK_TOUR_INTRO_USER_GRID');
    fireEvent.click(within(grid).getByRole('button', { name: /Ada/ }));

    const explanation = screen.getByText(/Ada (sees|matches)/);
    expect(explanation).toHaveTextContent(/Norway and the Pro plan/);
    expect(explanation).toHaveTextContent(/both constraints/);
    expect(screen.getByText('"NO"')).toBeInTheDocument();
    expect(screen.getByText('"Pro"')).toBeInTheDocument();

    const excludedByCountry = generateIntroUsers(20).find(
        (user) => !['NO', 'US'].includes(user.country.code),
    )!;
    fireEvent.click(
        within(grid).getByRole('button', {
            name: new RegExp(excludedByCountry.name),
        }),
    );
    expect(
        screen.getByText(
            new RegExp(
                `${excludedByCountry.name} doesn't see my-feature because ${excludedByCountry.country.label} is not one of the targeted countries`,
            ),
        ),
    ).toBeInTheDocument();
});

test('shows the evaluation details in the preview panel', () => {
    renderIntro();
    next();

    const grid = screen.getByTestId('QUICK_TOUR_INTRO_USER_GRID');
    fireEvent.click(within(grid).getByRole('button', { name: /Ada/ }));

    const panel = screen.getByTestId('QUICK_TOUR_INTRO_POPOVER');
    expect(within(panel).getByText('Feature enabled')).toBeInTheDocument();
    expect(within(panel).getByText('Context')).toBeInTheDocument();
    expect(within(panel).getByText('"NO"')).toBeInTheDocument();
});

test('links constraints to the activation strategy documentation', async () => {
    renderIntro();
    next();

    const title = screen.getByTestId('QUICK_TOUR_INTRO_CONSTRAINTS_TITLE');
    fireEvent.mouseOver(within(title).getByLabelText('Help'));
    expect(
        await screen.findByText(/Every constraint on a strategy must match/),
    ).toBeInTheDocument();
    expect(
        screen.getByRole('link', {
            name: 'Read more in the documentation',
        }),
    ).toHaveAttribute(
        'href',
        'https://docs.getunleash.io/concepts/activation-strategies#constraints',
    );
});

test('links variants to the strategy variants documentation', async () => {
    renderIntro();
    next();
    next();

    const title = screen.getByTestId('QUICK_TOUR_INTRO_VARIANTS_TITLE');
    fireEvent.mouseOver(within(title).getByLabelText('Help'));
    expect(
        await screen.findByText(/Variants split enabled users/),
    ).toBeInTheDocument();
    expect(
        screen.getByRole('link', {
            name: 'Read more in the documentation',
        }),
    ).toHaveAttribute(
        'href',
        'https://docs.getunleash.io/concepts/strategy-variants',
    );
});

test('manages variants and previews the exact assigned experience', async () => {
    renderIntro();
    next();
    next();

    expect(
        screen.queryByTestId('QUICK_TOUR_INTRO_VARIANT_SEGMENT_C'),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('QUICK_TOUR_INTRO_ADD_VARIANT_BUTTON'));
    expect(
        screen.getByTestId('QUICK_TOUR_INTRO_VARIANT_SEGMENT_C'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('QUICK_TOUR_INTRO_ADD_VARIANT_BUTTON'));
    expect(
        screen.getByTestId('QUICK_TOUR_INTRO_VARIANT_SEGMENT_D'),
    ).toBeInTheDocument();
    expect(
        screen.queryByTestId('QUICK_TOUR_INTRO_ADD_VARIANT_BUTTON'),
    ).not.toBeInTheDocument();
    fireEvent.mouseOver(
        screen.getByTestId('QUICK_TOUR_INTRO_VARIANT_SEGMENT_A'),
    );
    const payload = await screen.findByTestId(
        'QUICK_TOUR_INTRO_VARIANT_PAYLOAD',
    );
    expect(payload).toHaveTextContent('"placeholder": "Search by keyword"');
    expect(payload).toHaveTextContent('"accent":');

    const grid = screen.getByTestId('QUICK_TOUR_INTRO_USER_GRID');
    fireEvent.click(within(grid).getAllByRole('button')[0]);
    expect(screen.getByText(/Variant [ABCD] enabled/)).toBeInTheDocument();
    expect(
        screen.getByText(/Ada sees my-feature variant [ABCD] because/),
    ).toBeInTheDocument();
    expect(
        screen.getByText(/Variant [ABCD] has a 25% allocation/),
    ).toBeInTheDocument();
    expect(
        screen.getByText(/Ada's assignment stays sticky/),
    ).toBeInTheDocument();
    expect(
        screen.queryByTestId('QUICK_TOUR_INTRO_PAYLOAD'),
    ).not.toBeInTheDocument();
});

test('hands the idle nudge from the toggle to Next once production is on', () => {
    vi.useFakeTimers();
    renderIntro();

    act(() => {
        vi.advanceTimersByTime(3000);
    });
    expect(
        screen.getByText('Turn on my-feature in production'),
    ).toBeInTheDocument();
    expect(
        screen.queryByText('Click Next to continue'),
    ).not.toBeInTheDocument();

    fireEvent.click(
        screen.getByRole('switch', {
            name: 'Toggle my-feature in production',
        }),
    );
    act(() => {
        vi.advanceTimersByTime(3000);
    });
    expect(screen.getByText('Click Next to continue')).toBeInTheDocument();
    vi.useRealTimers();
});

test('dragging the slider defers the Next nudge', () => {
    vi.useFakeTimers();
    renderIntro();

    fireEvent.click(
        screen.getByRole('switch', {
            name: 'Toggle my-feature in production',
        }),
    );
    act(() => {
        vi.advanceTimersByTime(2500);
    });
    fireEvent.change(screen.getByRole('slider', { name: 'Rollout %' }), {
        target: { value: '70' },
    });
    act(() => {
        vi.advanceTimersByTime(2500);
    });
    expect(
        screen.queryByText('Click Next to continue'),
    ).not.toBeInTheDocument();
    act(() => {
        vi.advanceTimersByTime(500);
    });
    expect(screen.getByText('Click Next to continue')).toBeInTheDocument();
    vi.useRealTimers();
});
