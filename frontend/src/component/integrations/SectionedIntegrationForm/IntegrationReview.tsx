import { type ChangeEvent, useId } from 'react';
import { Switch, styled } from '@mui/material';
import Input from 'component/common/Input/Input';

const StyledReview = styled('div')(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(3),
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

interface IIntegrationReviewProps {
    description: string;
    onDescriptionChange: (description: string) => void;
    isEnabled: boolean;
    onToggleEnabled: () => void;
}

export const IntegrationReview = ({
    description,
    onDescriptionChange,
    isEnabled,
    onToggleEnabled,
}: IIntegrationReviewProps) => {
    const switchId = useId();
    const switchDescriptionId = useId();

    return (
        <StyledReview>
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
