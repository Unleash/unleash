import { type ChangeEvent, useId } from 'react';
import { Button, Switch, styled } from '@mui/material';
import Input from 'component/common/Input/Input';

const StyledReview = styled('div')(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(3),
}));

const StyledRows = styled('dl')(({ theme }) => ({
    margin: 0,
    padding: theme.spacing(2, 3),
    background: theme.palette.background.elevation1,
    borderRadius: theme.shape.borderRadiusLarge,
}));

const StyledRow = styled('div')(({ theme }) => ({
    display: 'grid',
    gridTemplateColumns: `minmax(${theme.spacing(12)}, 1fr) 3fr auto`,
    alignItems: 'center',
    columnGap: theme.spacing(2),
    paddingBlock: theme.spacing(1.5),
    fontSize: theme.typography.body2.fontSize,
    '& + &': {
        borderTop: `1px solid ${theme.palette.divider}`,
    },
}));

const StyledRowLabel = styled('dt')(({ theme }) => ({
    color: theme.palette.text.secondary,
}));

const StyledRowValue = styled('dd')(({ theme }) => ({
    margin: 0,
    fontWeight: theme.typography.fontWeightBold,
    overflowWrap: 'anywhere',
}));

const StyledRowAction = styled('dd')({
    margin: 0,
});

const StyledEditButton = styled(Button)(({ theme }) => ({
    color: theme.palette.primary.dark,
}));

const StyledSwitchRow = styled('div')(({ theme }) => ({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing(2),
}));

const StyledSwitchLabel = styled('label')(({ theme }) => ({
    display: 'block',
    fontSize: theme.typography.body2.fontSize,
    fontWeight: theme.typography.fontWeightBold,
}));

const StyledSwitchDescription = styled('p')(({ theme }) => ({
    margin: 0,
    fontSize: theme.typography.body2.fontSize,
    color: theme.palette.text.secondary,
}));

const StyledDescriptionInput = styled(Input)({
    width: '100%',
});

const StyledOptional = styled('span')(({ theme }) => ({
    fontWeight: theme.typography.fontWeightRegular,
    color: theme.palette.text.secondary,
}));

interface IIntegrationReviewRow {
    id: string;
    title: string;
    summary: string;
}

interface IIntegrationReviewProps {
    rows: IIntegrationReviewRow[];
    onEdit: (stepId: string) => void;
    description: string;
    onDescriptionChange: (description: string) => void;
    isEnabled: boolean;
    onToggleEnabled: () => void;
}

export const IntegrationReview = ({
    rows,
    onEdit,
    description,
    onDescriptionChange,
    isEnabled,
    onToggleEnabled,
}: IIntegrationReviewProps) => {
    const switchId = useId();
    const switchDescriptionId = useId();

    return (
        <StyledReview>
            <StyledRows>
                {rows.map(({ id, title, summary }) => (
                    <StyledRow key={id}>
                        <StyledRowLabel>{title}</StyledRowLabel>
                        <StyledRowValue>{summary}</StyledRowValue>
                        <StyledRowAction>
                            <StyledEditButton
                                type='button'
                                size='small'
                                aria-label={`Edit ${title}`}
                                onClick={() => onEdit(id)}
                            >
                                Edit
                            </StyledEditButton>
                        </StyledRowAction>
                    </StyledRow>
                ))}
            </StyledRows>
            <StyledDescriptionInput
                multiline
                minRows={2}
                label={
                    <>
                        Description <StyledOptional>(optional)</StyledOptional>
                    </>
                }
                name='description'
                placeholder='e.g. Production changes for the checkout team'
                value={description}
                onChange={(event: ChangeEvent<HTMLTextAreaElement>) =>
                    onDescriptionChange(event.target.value)
                }
            />
            <StyledSwitchRow>
                <div>
                    <StyledSwitchLabel htmlFor={switchId}>
                        Enable the integration
                    </StyledSwitchLabel>
                    <StyledSwitchDescription id={switchDescriptionId}>
                        Turn off to keep the integration saved without it
                        running.
                    </StyledSwitchDescription>
                </div>
                <Switch
                    id={switchId}
                    checked={isEnabled}
                    onChange={onToggleEnabled}
                    slotProps={{
                        input: { 'aria-describedby': switchDescriptionId },
                    }}
                />
            </StyledSwitchRow>
        </StyledReview>
    );
};
