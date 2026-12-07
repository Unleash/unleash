import { type ElementType, useId } from 'react';
import {
    Checkbox,
    FormControl,
    FormControlLabel,
    FormGroup,
    FormLabel,
    styled,
    TextField,
} from '@mui/material';
import { visuallyHidden } from '@mui/utils';
import { ScreenReaderOnly } from 'component/common/ScreenReaderOnly/ScreenReaderOnly';
import type { SurveyAnswer, SurveyQuestion } from '../survey.ts';
import { RatingScalePoints } from '../RatingScalePoints/RatingScalePoints.tsx';

const StyledPrompt = styled(FormLabel)<{ component?: ElementType }>(
    ({ theme }) => ({
        color: theme.palette.text.primary,
        fontSize: theme.typography.body2.fontSize,
        fontWeight: theme.typography.fontWeightBold,
        marginBottom: theme.spacing(0.5),
    }),
);

const StyledScaleLabels = styled('div')(({ theme }) => ({
    display: 'flex',
    justifyContent: 'space-between',
    gap: theme.spacing(2),
    marginTop: theme.spacing(0.75),
    color: theme.palette.text.secondary,
    fontSize: theme.typography.caption.fontSize,
    // This only matters when the labels are long enough
    // to wrap.
    '& > :last-child': {
        textAlign: 'right',
    },
}));

interface QuestionProps<Type extends SurveyQuestion['type']> {
    question: Extract<SurveyQuestion, { type: Type }>;
    value: SurveyAnswer | undefined;
    onChange: (value: SurveyAnswer | undefined) => void;
}

const RatingQuestion = ({
    question,
    value,
    onChange,
}: QuestionProps<'rating'>) => {
    const name = useId();
    const promptId = useId();
    const minLabelId = useId();
    const maxLabelId = useId();
    const { scale, minLabel, maxLabel } = question;
    const hasLabels = Boolean(minLabel || maxLabel);

    const describedBy = (point: number) => {
        if (point === 1 && minLabel) {
            return minLabelId;
        }
        if (point === scale && maxLabel) {
            return maxLabelId;
        }
        return undefined;
    };

    return (
        <FormControl fullWidth>
            <StyledPrompt
                id={promptId}
                component='span'
                required={question.required}
            >
                {question.prompt}
            </StyledPrompt>
            <RatingScalePoints
                scale={scale}
                role='radiogroup'
                aria-labelledby={promptId}
                aria-required={question.required}
                renderInput={(point) => (
                    <input
                        type='radio'
                        name={name}
                        value={point}
                        checked={value === point}
                        aria-describedby={describedBy(point)}
                        onChange={() => onChange(point)}
                        // A checked radio fires no change event, so picking
                        // it again is caught here to clear the answer.
                        onClick={() => {
                            if (value === point) {
                                onChange(undefined);
                            }
                        }}
                        // Browsers ignore Space on a checked radio, which
                        // would leave keyboard users no way to clear it.
                        onKeyDown={(event) => {
                            if (event.key === ' ' && value === point) {
                                event.preventDefault();
                                onChange(undefined);
                            }
                        }}
                        style={visuallyHidden}
                    />
                )}
            />
            {hasLabels ? (
                <StyledScaleLabels>
                    <span id={minLabelId}>{minLabel}</span>
                    <span id={maxLabelId}>{maxLabel}</span>
                </StyledScaleLabels>
            ) : null}
        </FormControl>
    );
};

const MultiChoiceQuestion = ({
    question,
    value,
    onChange,
}: QuestionProps<'multi-choice'>) => {
    const requiredHintId = useId();
    const selected = Array.isArray(value) ? value : [];
    const toggle = (option: string) => {
        const next = selected.includes(option)
            ? selected.filter((item) => item !== option)
            : [...selected, option];
        const picked = question.options.filter((item) => next.includes(item));
        onChange(picked.length > 0 ? picked : undefined);
    };
    return (
        // aria-required isn't supported on a group role, so the requirement
        // is described instead.
        <FormControl
            component='fieldset'
            aria-describedby={question.required ? requiredHintId : undefined}
        >
            <StyledPrompt component='legend' required={question.required}>
                {question.prompt}
            </StyledPrompt>
            {question.required ? (
                <ScreenReaderOnly id={requiredHintId}>
                    Pick at least one option
                </ScreenReaderOnly>
            ) : null}
            <FormGroup>
                {question.options.map((option) => (
                    <FormControlLabel
                        key={option}
                        label={option}
                        control={
                            <Checkbox
                                size='small'
                                checked={selected.includes(option)}
                                onChange={() => toggle(option)}
                            />
                        }
                        slotProps={{ typography: { variant: 'body2' } }}
                    />
                ))}
            </FormGroup>
        </FormControl>
    );
};

const FreeTextQuestion = ({
    question,
    value,
    onChange,
}: QuestionProps<'free-text'>) => {
    const inputId = useId();
    return (
        <FormControl fullWidth>
            <StyledPrompt htmlFor={inputId} required={question.required}>
                {question.prompt}
            </StyledPrompt>
            <TextField
                id={inputId}
                value={typeof value === 'string' ? value : ''}
                onChange={(event) => onChange(event.target.value)}
                placeholder='Your answer here'
                multiline
                minRows={2}
                size='small'
                variant='outlined'
                fullWidth
                // Not `required`: the survey card checks answers itself, so the
                // browser's own validation must not step in on submit.
                slotProps={{
                    htmlInput: { 'aria-required': question.required },
                }}
            />
        </FormControl>
    );
};

export const QuestionField = ({
    question,
    value,
    onChange,
}: QuestionProps<SurveyQuestion['type']>) => {
    switch (question.type) {
        case 'rating':
            return (
                <RatingQuestion
                    question={question}
                    value={value}
                    onChange={onChange}
                />
            );
        case 'multi-choice':
            return (
                <MultiChoiceQuestion
                    question={question}
                    value={value}
                    onChange={onChange}
                />
            );
        case 'free-text':
            return (
                <FreeTextQuestion
                    question={question}
                    value={value}
                    onChange={onChange}
                />
            );
    }
};
