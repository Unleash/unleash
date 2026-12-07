import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { render } from 'utils/testRenderer';
import type { SurveyAnswer, SurveyQuestion } from '../survey.ts';
import { QuestionField } from './QuestionField.tsx';

type RatingQuestion = Extract<SurveyQuestion, { type: 'rating' }>;
type FreeTextQuestion = Extract<SurveyQuestion, { type: 'free-text' }>;
type MultiChoiceQuestion = Extract<SurveyQuestion, { type: 'multi-choice' }>;

const ratingQuestion = (
    overrides: Partial<RatingQuestion> = {},
): RatingQuestion => ({
    id: 'rate',
    type: 'rating',
    prompt: 'Rate this page',
    required: false,
    scale: 5,
    ...overrides,
});

const freeTextQuestion = (
    overrides: Partial<FreeTextQuestion> = {},
): FreeTextQuestion => ({
    id: 'why',
    type: 'free-text',
    prompt: 'Anything else?',
    required: false,
    ...overrides,
});

const multiChoiceQuestion = (
    overrides: Partial<MultiChoiceQuestion> = {},
): MultiChoiceQuestion => ({
    id: 'role',
    type: 'multi-choice',
    prompt: 'What is your role?',
    required: false,
    options: ['Developer', 'PM', 'Other'],
    ...overrides,
});

const AnsweredQuestion = ({ question }: { question: SurveyQuestion }) => {
    const [answer, setAnswer] = useState<SurveyAnswer>();
    return (
        <QuestionField
            question={question}
            value={answer}
            onChange={setAnswer}
        />
    );
};

const renderQuestion = (question: SurveyQuestion) =>
    render(<AnsweredQuestion question={question} />);

describe('QuestionField', () => {
    it("offers a numbered point for each step of the question's scale", () => {
        renderQuestion(ratingQuestion({ scale: 3 }));

        expect(screen.getByRole('radio', { name: '3' })).toBeInTheDocument();
        expect(
            screen.queryByRole('radio', { name: '4' }),
        ).not.toBeInTheDocument();
    });

    it('records the picked rating', () => {
        renderQuestion(ratingQuestion());

        fireEvent.click(screen.getByRole('radio', { name: '2' }));

        expect(screen.getByRole('radio', { name: '2' })).toBeChecked();
    });

    it('clears the rating when the picked point is clicked again', () => {
        renderQuestion(ratingQuestion());
        fireEvent.click(screen.getByRole('radio', { name: '2' }));

        fireEvent.click(screen.getByRole('radio', { name: '2' }));

        expect(
            screen.queryByRole('radio', { checked: true }),
        ).not.toBeInTheDocument();
    });

    it('clears the rating when Space is pressed on the picked point', () => {
        renderQuestion(ratingQuestion());
        fireEvent.click(screen.getByRole('radio', { name: '2' }));

        // Unlike browsers, user-event clicks a checked radio on Space, which
        // would clear it even without the key handler.
        fireEvent.keyDown(screen.getByRole('radio', { name: '2' }), {
            key: ' ',
        });

        expect(
            screen.queryByRole('radio', { checked: true }),
        ).not.toBeInTheDocument();
    });

    it('describes the ends of the scale with their labels', () => {
        renderQuestion(
            ratingQuestion({
                scale: 7,
                minLabel: 'Very difficult',
                maxLabel: 'Very easy',
            }),
        );

        expect(
            screen.getByRole('radio', { name: '1' }),
        ).toHaveAccessibleDescription('Very difficult');
        expect(
            screen.getByRole('radio', { name: '7' }),
        ).toHaveAccessibleDescription('Very easy');
        expect(
            screen.getByRole('radio', { name: '4' }),
        ).not.toHaveAccessibleDescription();
    });

    it('shows only the scale labels that are set', () => {
        renderQuestion(ratingQuestion({ maxLabel: 'Love it' }));

        expect(screen.getByText('Love it')).toBeInTheDocument();
        expect(screen.getByRole('radio', { name: '1' })).not.toHaveAttribute(
            'aria-describedby',
        );
    });

    it('offers a checkbox per option under the prompt', () => {
        renderQuestion(multiChoiceQuestion());

        const group = screen.getByRole('group', { name: 'What is your role?' });
        expect(
            within(group)
                .getAllByRole('checkbox')
                .map((checkbox) => checkbox.closest('label')?.textContent),
        ).toEqual(['Developer', 'PM', 'Other']);
    });

    it('unpicks an option when it is clicked again', () => {
        renderQuestion(multiChoiceQuestion());
        fireEvent.click(screen.getByRole('checkbox', { name: 'PM' }));
        expect(screen.getByRole('checkbox', { name: 'PM' })).toBeChecked();

        fireEvent.click(screen.getByRole('checkbox', { name: 'PM' }));

        expect(screen.getByRole('checkbox', { name: 'PM' })).not.toBeChecked();
    });

    it('records the typed answer', () => {
        renderQuestion(freeTextQuestion());

        fireEvent.change(screen.getByLabelText('Anything else?'), {
            target: { value: 'More please' },
        });

        expect(screen.getByLabelText('Anything else?')).toHaveValue(
            'More please',
        );
    });

    it('marks a required rating as required', () => {
        renderQuestion(ratingQuestion({ required: true }));

        expect(
            screen.getByRole('radiogroup', { name: 'Rate this page' }),
        ).toBeRequired();
    });

    it('does not mark an optional rating as required', () => {
        renderQuestion(ratingQuestion());

        expect(
            screen.getByRole('radiogroup', { name: 'Rate this page' }),
        ).not.toBeRequired();
    });

    it('marks a required free-text answer as required', () => {
        renderQuestion(freeTextQuestion({ required: true }));

        expect(
            screen.getByRole('textbox', { name: 'Anything else?' }),
        ).toBeRequired();
    });

    it('does not mark an optional free-text answer as required', () => {
        renderQuestion(freeTextQuestion());

        expect(
            screen.getByRole('textbox', { name: 'Anything else?' }),
        ).not.toBeRequired();
    });

    it('tells assistive tech that a required multi-choice needs an answer', () => {
        renderQuestion(multiChoiceQuestion({ required: true }));

        expect(
            screen.getByRole('group', { name: 'What is your role?' }),
        ).toHaveAccessibleDescription('Pick at least one option');
    });

    it('does not describe an optional multi-choice as required', () => {
        renderQuestion(multiChoiceQuestion());

        expect(
            screen.getByRole('group', { name: 'What is your role?' }),
        ).not.toHaveAccessibleDescription();
    });

    it('marks a required rating as required for assistive tech', () => {
        renderQuestion(ratingQuestion({ required: true }));

        expect(
            screen.getByRole('radiogroup', { name: 'Rate this page' }),
        ).toBeRequired();
    });

    it('does not mark an optional rating as required', () => {
        renderQuestion(ratingQuestion());

        expect(
            screen.getByRole('radiogroup', { name: 'Rate this page' }),
        ).not.toBeRequired();
    });

    it('marks a required free-text answer as required for assistive tech', () => {
        renderQuestion(freeTextQuestion({ required: true }));

        expect(
            screen.getByRole('textbox', { name: 'Anything else?' }),
        ).toBeRequired();
    });

    it('does not mark an optional free-text answer as required', () => {
        renderQuestion(freeTextQuestion());

        expect(
            screen.getByRole('textbox', { name: 'Anything else?' }),
        ).not.toBeRequired();
    });
});
