import { styled, type Theme } from '@mui/material';
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown';
import { PendingAccessRequestsIndicator } from 'component/admin/users/AccessRequestsNotifications/PendingAccessRequestsIndicator';

export const SUB_ITEM_INDENT = 3.875;

export const SIDEBAR_ITEM_PADDING_X = 0.5;

export const SIDEBAR_ITEM_GAP = 1;

// The footer buttons sit 12px from the screen edge, inside MUI's default 16px
// margin, which would push footer menus out of line with their buttons.
export const SIDEBAR_MENU_MARGIN_THRESHOLD = 8;

export const sidebarItemStyles = (theme: Theme) => ({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: theme.spacing(SIDEBAR_ITEM_GAP),
    width: '100%',
    minHeight: 28,
    padding: theme.spacing(0.25, SIDEBAR_ITEM_PADDING_X),
    borderRadius: theme.shape.borderRadius,
    color: theme.palette.appShell.inactiveItemText,
    fontSize: theme.typography.body2.fontSize,
    fontWeight: theme.typography.fontWeightMedium,
    lineHeight: '24px',
    textAlign: 'left' as const,
    textDecoration: 'none',
    '&:hover': {
        backgroundColor: theme.palette.action.hover,
    },
    '&.Mui-focusVisible, &:focus-visible': {
        outline: `2px solid ${theme.palette.primary.main}`,
        outlineOffset: -2,
    },
    // Only the selected item. A group that contains it keeps the inactive look.
    '&[aria-current="page"]': {
        color: theme.palette.appShell.activeItemText,
        backgroundColor: theme.palette.action.selected,
        fontWeight: theme.typography.fontWeightBold,
    },
});

export const SidebarItemIcon = styled('span')(({ theme }) => ({
    display: 'inline-flex',
    color: 'inherit',
    '& svg': {
        fontSize: theme.spacing(2.25),
    },
}));

export const SidebarCaret = styled(ArrowDropDownIcon, {
    shouldForwardProp: (prop) => prop !== 'expanded',
})<{ expanded: boolean }>(({ theme, expanded }) => ({
    flex: 'none',
    fontSize: theme.spacing(2),
    color: theme.palette.text.secondary,
    transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)',
    transition: theme.transitions.create('transform', {
        duration: theme.transitions.duration.shortest,
    }),
}));

// Moves the dot closer to the text and a bit lower, so it doesn't touch the top edge of the hover highlight.
export const SidebarPendingAccessRequestsIndicator = styled(
    PendingAccessRequestsIndicator,
)(({ theme }) => ({
    marginLeft: theme.spacing(-0.375),
    marginTop: theme.spacing(0.5),
}));
