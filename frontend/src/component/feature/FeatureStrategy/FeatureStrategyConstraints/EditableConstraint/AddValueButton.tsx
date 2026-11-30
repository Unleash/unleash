import Add from '@mui/icons-material/Add';
import WarningIcon from '@mui/icons-material/ReportProblemOutlined';
import { Button, styled } from '@mui/material';
import { forwardRef } from 'react';

type Props = {
    showMissingValuesWarning: boolean;
    onClick: () => void;
};

const StyledButton = styled(Button)(({ theme }) => ({
    fontWeight: theme.typography.fontWeightMedium,
    padding: theme.spacing(0, 1),
    minWidth: 'auto',
    borderRadius: theme.shape.borderRadiusSmall,
    color: theme.palette.primary.main,
    '&:hover': {
        backgroundColor: theme.palette.primary.container,
    },
    '&[data-warning="true"]': {
        color: theme.palette.warning.dark,
    },
    '&[data-warning="true"]:hover': {
        backgroundColor: theme.palette.warning.container,
    },
}));

const Content = styled('span')(({ theme }) => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: theme.spacing(0.5),
    lineHeight: 1,
    '[data-warning="true"] &': {
        borderBottom: `1px dashed ${theme.palette.warning.dark}`,
    },
}));

export const AddValueButton = forwardRef<HTMLButtonElement, Props>(
    ({ showMissingValuesWarning, onClick }, ref) => (
        <StyledButton
            ref={ref}
            data-warning={showMissingValuesWarning}
            variant='text'
            size='medium'
            onClick={onClick}
            data-testid='CONSTRAINT_ADD_VALUES_BUTTON'
        >
            <Content>
                {showMissingValuesWarning ? (
                    <WarningIcon sx={{ fontSize: 14 }} />
                ) : (
                    <Add sx={{ fontSize: 14 }} />
                )}
                Add value
            </Content>
        </StyledButton>
    ),
);
