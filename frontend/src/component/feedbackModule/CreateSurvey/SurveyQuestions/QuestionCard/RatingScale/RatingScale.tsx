import { useRef, useState } from 'react';
import { Button, OutlinedInput, styled } from '@mui/material';
import EditOutlined from '@mui/icons-material/EditOutlined';
import { Truncator } from 'component/common/Truncator/Truncator';

const StyledBoxes = styled('div')(({ theme }) => ({
    display: 'flex',
    gap: theme.spacing(0.75),
}));

const StyledBox = styled('span')(({ theme }) => ({
    flex: 1,
    height: theme.spacing(5.5),
    display: 'grid',
    placeItems: 'center',
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: theme.shape.borderRadiusMedium,
    backgroundColor: theme.palette.background.paper,
    fontSize: theme.typography.body2.fontSize,
}));

const StyledLabels = styled('div')(({ theme }) => ({
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: theme.spacing(2),
    minHeight: theme.spacing(4.5),
    marginTop: theme.spacing(0.5),
}));

const StyledLabelButton = styled(Button)(({ theme }) => ({
    maxWidth: '45%',
    fontWeight: theme.typography.fontWeightRegular,
    backgroundColor: theme.palette.background.elevation2,
    '&:hover': {
        backgroundColor: theme.palette.divider,
    },
    '& .MuiButton-endIcon': {
        color: theme.palette.text.secondary,
    },
}));

const StyledLabelInput = styled(OutlinedInput)({
    width: 200,
    maxWidth: '45%',
});

interface ScaleLabelProps {
    name: string;
    value: string;
    align: 'left' | 'right';
    onChange: (value: string) => void;
}

const ScaleLabel = ({ name, value, align, onChange }: ScaleLabelProps) => {
    const [valueBeforeEdit, setValueBeforeEdit] = useState<string | null>(null);
    // Focus goes back to the label only when editing ends from the keyboard;
    // a click elsewhere has already moved it where the user wants it.
    const refocusButton = useRef(false);

    const finishEditing = (refocus: boolean) => {
        refocusButton.current = refocus;
        setValueBeforeEdit(null);
    };

    if (valueBeforeEdit !== null) {
        return (
            <StyledLabelInput
                size='medium'
                autoFocus
                value={value}
                placeholder='Add label'
                onChange={(event) => onChange(event.target.value)}
                onBlur={() => finishEditing(false)}
                onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                        event.preventDefault();
                        finishEditing(true);
                    } else if (event.key === 'Escape') {
                        event.stopPropagation();
                        onChange(valueBeforeEdit);
                        finishEditing(true);
                    }
                }}
                inputProps={{
                    'aria-label': name,
                    style: { textAlign: align },
                }}
            />
        );
    }

    const shown = value.trim();
    return (
        <StyledLabelButton
            variant='text'
            color='inherit'
            size='medium'
            endIcon={<EditOutlined />}
            ref={(button: HTMLButtonElement | null) => {
                if (button && refocusButton.current) {
                    refocusButton.current = false;
                    button.focus();
                }
            }}
            aria-label={`${name}: ${shown || 'Add label'}`}
            onClick={() => setValueBeforeEdit(value)}
        >
            <Truncator
                title={shown}
                color={shown ? undefined : 'text.secondary'}
            >
                {shown || 'Add label'}
            </Truncator>
        </StyledLabelButton>
    );
};

interface RatingScaleProps {
    scale: number;
    minLabel: string;
    maxLabel: string;
    onChange: (labels: { minLabel: string; maxLabel: string }) => void;
}

export const RatingScale = ({
    scale,
    minLabel,
    maxLabel,
    onChange,
}: RatingScaleProps) => (
    <div>
        {/* The Scale select already tells assistive technology how many
            points there are. */}
        <StyledBoxes aria-hidden>
            {Array.from({ length: scale }, (_, index) => (
                <StyledBox key={index}>{index + 1}</StyledBox>
            ))}
        </StyledBoxes>
        <StyledLabels>
            <ScaleLabel
                name='Lowest label'
                value={minLabel}
                align='left'
                onChange={(label) => onChange({ minLabel: label, maxLabel })}
            />
            <ScaleLabel
                name='Highest label'
                value={maxLabel}
                align='right'
                onChange={(label) => onChange({ minLabel, maxLabel: label })}
            />
        </StyledLabels>
    </div>
);
