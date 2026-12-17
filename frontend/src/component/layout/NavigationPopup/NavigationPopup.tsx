import { type FC, type ReactNode, useId } from 'react';
import {
    Box,
    IconButton,
    Paper,
    Typography,
    keyframes,
    styled,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';

const slideIn = keyframes({
    from: { opacity: 0, transform: 'translateX(1rem)' },
    to: { opacity: 1, transform: 'translateX(0)' },
});

const StyledPopup = styled(Paper)(({ theme }) => ({
    position: 'fixed',
    bottom: theme.spacing(3),
    right: theme.spacing(3),
    zIndex: theme.zIndex.appBar - 1,
    width: 420,
    maxWidth: `calc(100vw - ${theme.spacing(6)})`,
    display: 'flex',
    alignItems: 'flex-start',
    gap: theme.spacing(1.5),
    padding: theme.spacing(2),
    borderRadius: theme.shape.borderRadiusMedium,
    // Inverted surface, so the popup stands out against the page in both themes.
    backgroundColor: theme.palette.inverse.main,
    color: theme.palette.inverse.contrastText,
    boxShadow: theme.boxShadows.popup,
    // Ease-out-quint: fast start, long soft landing. `both` keeps the popup
    // hidden during the delay.
    animation: `${slideIn} 0.25s cubic-bezier(0.22, 1, 0.36, 1) 0.75s both`,
    '@media (prefers-reduced-motion: reduce)': {
        animation: 'none',
    },
}));

const StyledIcon = styled(Box, {
    shouldForwardProp: (prop) => prop !== 'tone',
})<{ tone: 'primary' | 'success' }>(({ theme, tone }) => ({
    display: 'flex',
    flexShrink: 0,
    padding: theme.spacing(0.5),
    borderRadius: theme.shape.borderRadius,
    backgroundColor: theme.palette[tone].container,
    color: theme.palette[tone].onContainer,
}));

const StyledContent = styled(Box)(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(0.5),
    flex: 1,
    minWidth: 0,
}));

const StyledDescription = styled(Typography)(({ theme }) => ({
    fontSize: theme.typography.body2.fontSize,
    opacity: 0.8,
}));

const StyledActions = styled(Box)(({ theme }) => ({
    display: 'flex',
    gap: theme.spacing(1),
    marginTop: theme.spacing(1),
}));

const StyledCloseButton = styled(IconButton)(({ theme }) => ({
    // Center the button on the title's first line: (24px line - 30px button) / 2.
    marginTop: theme.spacing(-0.375),
    opacity: 0.7,
    '&:hover': {
        opacity: 1,
    },
}));

export const NavigationPopup: FC<{
    icon: ReactNode;
    iconTone: 'primary' | 'success';
    title: string;
    description: string;
    actions: ReactNode;
    dismissLabel: string;
    onDismiss: () => void;
}> = ({
    icon,
    iconTone,
    title,
    description,
    actions,
    dismissLabel,
    onDismiss,
}) => {
    const titleId = useId();

    return (
        <StyledPopup role='region' aria-labelledby={titleId} elevation={0}>
            <StyledIcon tone={iconTone}>{icon}</StyledIcon>
            <StyledContent>
                <Typography id={titleId} variant='h2'>
                    {title}
                </Typography>
                <StyledDescription>{description}</StyledDescription>
                <StyledActions>{actions}</StyledActions>
            </StyledContent>
            <StyledCloseButton
                // Must stay a prop. On hover the theme paints icon buttons in the
                // same color as this popup's background, which hides the icon.
                // Only the color prop opts out of that; color in styled() doesn't.
                color='inherit'
                size='medium'
                aria-label={dismissLabel}
                onClick={onDismiss}
            >
                <CloseIcon fontSize='small' />
            </StyledCloseButton>
        </StyledPopup>
    );
};
