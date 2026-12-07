import { useId } from 'react';
import {
    Checkbox,
    Divider,
    FormControlLabel,
    IconButton,
    styled,
    Tooltip,
} from '@mui/material';
import DeleteOutlined from '@mui/icons-material/DeleteOutlined';
import { formFieldLabelId } from 'component/common/FormField/FormField';
import GeneralSelect from 'component/common/GeneralSelect/GeneralSelect';
import { HelpIcon } from 'component/common/HelpIcon/HelpIcon';
import Input from 'component/common/Input/Input';
import { MAX_RATING_SCALE, MIN_RATING_SCALE } from '../../../survey.ts';
import {
    type QuestionDraft,
    type QuestionErrors,
    type QuestionType,
    withType,
} from '../../surveyDraft.ts';
import { ChoiceOptions } from './ChoiceOptions/ChoiceOptions.tsx';
import { RatingScale } from './RatingScale/RatingScale.tsx';

const QUESTION_TYPES: { key: QuestionType; label: string }[] = [
    { key: 'rating', label: 'Rating' },
    { key: 'multi-choice', label: 'Multiple choice' },
    { key: 'free-text', label: 'Free text' },
];

const SCALES = Array.from(
    { length: MAX_RATING_SCALE - MIN_RATING_SCALE + 1 },
    (_, index) => {
        const scale = String(MIN_RATING_SCALE + index);
        return { key: scale, label: `${scale} points` };
    },
);

const StyledCard = styled('div')(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(2),
    padding: theme.spacing(2, 2, 1),
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: theme.shape.borderRadiusLarge,
    backgroundColor: theme.palette.background.paper,
}));

const StyledSettingsRow = styled('div')(({ theme }) => ({
    display: 'grid',
    gridTemplateColumns: '180px 180px',
    alignItems: 'start',
    gap: theme.spacing(2),
    [theme.breakpoints.down('md')]: {
        gridTemplateColumns: 'minmax(0, 1fr)',
    },
}));

const StyledScale = styled('div')({
    width: 180,
});

const StyledFooter = styled('div')(({ theme }) => ({
    display: 'flex',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: theme.spacing(1),
    paddingTop: theme.spacing(1),
    borderTop: `1px solid ${theme.palette.divider}`,
}));

interface QuestionCardProps {
    number: number;
    question: QuestionDraft;
    errors?: QuestionErrors;
    onChange: (question: QuestionDraft) => void;
    onRemove?: () => void;
}

export const QuestionCard = ({
    number,
    question,
    errors = {},
    onChange,
    onRemove,
}: QuestionCardProps) => {
    const promptId = useId();
    const update = (
        fields: Partial<Pick<QuestionDraft, 'id' | 'prompt' | 'required'>>,
    ) => onChange({ ...question, ...fields });

    return (
        <li>
            <StyledCard
                role='group'
                aria-labelledby={formFieldLabelId(promptId)}
            >
                <Input
                    id={promptId}
                    label={`Question ${number}`}
                    value={question.prompt}
                    onChange={(event) => update({ prompt: event.target.value })}
                    error={Boolean(errors.prompt)}
                    errorText={errors.prompt}
                    fullWidth
                />
                <StyledSettingsRow>
                    <GeneralSelect
                        label='Type'
                        value={question.type}
                        onChange={(type) => onChange(withType(question, type))}
                        options={QUESTION_TYPES}
                        MenuProps={{ disableScrollLock: true }}
                    />
                    <Input
                        label={
                            <>
                                ID
                                <HelpIcon
                                    tooltip='Answers to this question are stored under this ID.'
                                    size='16px'
                                />
                            </>
                        }
                        value={question.id}
                        onChange={(event) => update({ id: event.target.value })}
                        error={Boolean(errors.id)}
                        errorText={errors.id}
                        fullWidth
                    />
                </StyledSettingsRow>
                {question.type === 'rating' ? (
                    <>
                        <StyledScale>
                            <GeneralSelect
                                label='Scale'
                                value={String(question.scale)}
                                onChange={(scale) =>
                                    onChange({
                                        ...question,
                                        scale: Number(scale),
                                    })
                                }
                                options={SCALES}
                                MenuProps={{ disableScrollLock: true }}
                            />
                        </StyledScale>
                        <RatingScale
                            scale={question.scale}
                            minLabel={question.minLabel ?? ''}
                            maxLabel={question.maxLabel ?? ''}
                            onChange={(labels) =>
                                onChange({ ...question, ...labels })
                            }
                        />
                    </>
                ) : null}
                {question.type === 'multi-choice' ? (
                    <ChoiceOptions
                        options={question.options}
                        errors={errors.options}
                        onChange={(options) =>
                            onChange({ ...question, options })
                        }
                    />
                ) : null}
                <StyledFooter>
                    <Tooltip
                        title={
                            onRemove
                                ? 'Remove question'
                                : 'A survey needs at least one question'
                        }
                        arrow
                    >
                        <span>
                            <IconButton
                                aria-label='Remove question'
                                onClick={onRemove}
                                disabled={!onRemove}
                            >
                                <DeleteOutlined />
                            </IconButton>
                        </span>
                    </Tooltip>
                    <Divider orientation='vertical' flexItem />
                    <FormControlLabel
                        label='Required'
                        labelPlacement='start'
                        control={
                            <Checkbox
                                checked={question.required}
                                onChange={(event) =>
                                    update({ required: event.target.checked })
                                }
                            />
                        }
                    />
                </StyledFooter>
            </StyledCard>
        </li>
    );
};
