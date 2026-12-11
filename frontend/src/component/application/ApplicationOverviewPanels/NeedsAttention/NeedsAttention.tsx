import { Link, styled } from '@mui/material';
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded';
import { Link as RouterLink } from 'react-router';

// the look of the warning on the application page before this overview
const StyledBanner = styled('div')(({ theme }) => ({
    display: 'flex',
    gap: theme.spacing(1.5),
    padding: theme.spacing(2, 3),
    borderRadius: theme.shape.borderRadiusLarge,
    border: `1px solid ${theme.palette.warning.containerBorder}`,
    backgroundColor: theme.palette.warning.container,
    color: theme.palette.warning.main,
    fontSize: theme.fontSizes.smallBody,
}));

const StyledTitle = styled('p')(({ theme }) => ({
    margin: 0,
    color: theme.palette.warning.onContainer,
    fontWeight: theme.fontWeight.bold,
}));

const StyledNotices = styled('ul')(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(0.5),
    margin: theme.spacing(0.5, 0, 0),
    padding: 0,
    listStyle: 'none',
    color: theme.palette.warning.onContainer,
}));

export interface INotice {
    text: string;
    // where to act on it
    to?: string;
}

interface INeedsAttentionProps {
    notices: INotice[];
}

export const NeedsAttention = ({ notices }: INeedsAttentionProps) => (
    // nothing here is urgent enough to interrupt
    <StyledBanner role='status'>
        <WarningAmberRounded aria-hidden />
        <div>
            <StyledTitle>Needs attention</StyledTitle>
            <StyledNotices>
                {notices.map(({ text, to }) => (
                    <li key={text}>
                        {to ? (
                            <Link
                                component={RouterLink}
                                to={to}
                                color='inherit'
                                underline='always'
                            >
                                {text}
                            </Link>
                        ) : (
                            text
                        )}
                    </li>
                ))}
            </StyledNotices>
        </div>
    </StyledBanner>
);
