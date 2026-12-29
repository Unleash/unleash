import { type FC, type ReactNode, useId, useState } from 'react';
import { ButtonBase, Menu, MenuItem, styled } from '@mui/material';
import KeyboardArrowDownOutlined from '@mui/icons-material/KeyboardArrowDownOutlined';
import { Link } from 'react-router';
import type { BreadcrumbMenuItem } from './usePageBreadcrumbs.ts';

const StyledButton = styled(ButtonBase)(({ theme }) => ({
    gap: theme.spacing(0.5),
    maxWidth: theme.spacing(25),
    marginInline: theme.spacing(-0.5),
    padding: theme.spacing(0.25, 0.5),
    borderRadius: theme.shape.borderRadius,
    font: 'inherit',
    '&:hover, &[aria-expanded="true"]': {
        color: theme.palette.text.primary,
        backgroundColor: theme.palette.action.hover,
    },
    '&.Mui-focusVisible': {
        outline: `2px solid ${theme.palette.primary.main}`,
    },
}));

const StyledLabel = styled('span')({ minWidth: 0 });

const StyledMenuItem = styled(MenuItem)(({ theme }) => ({
    fontSize: theme.typography.body2.fontSize,
})) as typeof MenuItem;

export const BreadcrumbMenu: FC<{
    items: BreadcrumbMenuItem[];
    children: ReactNode;
}> = ({ items, children }) => {
    const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
    const id = useId();
    const buttonId = `${id}-button`;
    const menuId = `${id}-menu`;
    const open = Boolean(anchorEl);
    const close = () => setAnchorEl(null);

    return (
        <>
            <StyledButton
                id={buttonId}
                aria-haspopup='menu'
                aria-expanded={open}
                aria-controls={open ? menuId : undefined}
                onClick={(event) => setAnchorEl(event.currentTarget)}
            >
                <StyledLabel>{children}</StyledLabel>
                <KeyboardArrowDownOutlined fontSize='small' />
            </StyledButton>
            <Menu
                id={menuId}
                anchorEl={anchorEl}
                open={open}
                onClose={close}
                disableScrollLock
                slotProps={{ list: { 'aria-labelledby': buttonId } }}
            >
                {items.map(({ label, to, isCurrent }) => (
                    <StyledMenuItem
                        key={to}
                        component={Link}
                        to={to}
                        selected={isCurrent}
                        aria-current={isCurrent ? 'page' : undefined}
                        onClick={close}
                    >
                        {label}
                    </StyledMenuItem>
                ))}
            </Menu>
        </>
    );
};
