import { Dialog, IconButton, styled } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { useNavigate } from 'react-router';
import useProjects from 'hooks/api/getters/useProjects/useProjects';
import { useUiFlag } from 'hooks/useUiFlag';
import { Intro } from './Intro.tsx';

const StyledDialog = styled(Dialog)(({ theme }) => ({
    '& .MuiDialog-paper': {
        borderRadius: theme.shape.borderRadiusLarge,
        maxWidth: theme.spacing(180),
        width: '100%',
        height: '90vh',
        maxHeight: `calc(100vh - ${theme.spacing(6)})`,
        overflow: 'hidden',
        [theme.breakpoints.down('md')]: {
            height: '100%',
            maxHeight: '100vh',
            borderRadius: 0,
            overflow: 'auto',
        },
    },
}));

const StyledClose = styled(IconButton)(({ theme }) => ({
    position: 'absolute',
    top: theme.spacing(1),
    right: theme.spacing(1),
    zIndex: 1,
    width: 28,
    height: 28,
    padding: theme.spacing(0.5),
    borderRadius: '50%',
    color: theme.palette.text.secondary,
    '&:hover': {
        backgroundColor: theme.palette.action.hover,
    },
}));

interface IIntroDialogProps {
    open: boolean;
    onClose: () => void;
    onExited: () => void;
    onFinish: () => void;
}

const IntroDialogContent = ({
    onClose,
    onFinish,
}: Pick<IIntroDialogProps, 'onClose' | 'onFinish'>) => {
    const navigate = useNavigate();
    const advancedStepsEnabled = useUiFlag('onboardingIntroTourAdvancedTopics');
    const { projects } = useProjects();

    const handleComplete = () => {
        onClose();
        navigate(
            projects.length === 1 ? `/projects/${projects[0].id}` : '/projects',
        );
    };

    return (
        <Intro
            onComplete={handleComplete}
            onFinish={onFinish}
            advancedStepsEnabled={advancedStepsEnabled}
        />
    );
};

export const IntroDialog = ({
    open,
    onClose,
    onExited,
    onFinish,
}: IIntroDialogProps) => (
    <StyledDialog
        open={open}
        onClose={onClose}
        maxWidth={false}
        slotProps={{ transition: { onExited } }}
    >
        <StyledClose onClick={onClose} aria-label='Close' size='small'>
            <CloseIcon fontSize='small' />
        </StyledClose>
        <IntroDialogContent onClose={onClose} onFinish={onFinish} />
    </StyledDialog>
);
