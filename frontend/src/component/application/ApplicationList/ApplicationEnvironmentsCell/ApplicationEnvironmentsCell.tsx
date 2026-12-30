import { useNavigate } from 'react-router';
import { styled, Typography } from '@mui/material';
import { TextCell } from 'component/common/Table/cells/TextCell/TextCell';
import { TooltipLink } from 'component/common/TooltipLink/TooltipLink';
import { pluralize } from '../../pluralize.ts';

const StyledName = styled(Typography)(({ theme }) => ({
    fontSize: theme.fontSizes.smallerBody,
}));

interface IApplicationEnvironmentsCellProps {
    appName: string;
    environments?: string[];
}

export const ApplicationEnvironmentsCell = ({
    appName,
    environments = [],
}: IApplicationEnvironmentsCellProps) => {
    const navigate = useNavigate();

    return (
        <TextCell>
            {environments.length > 0 ? (
                <TooltipLink
                    component='button'
                    onClick={() =>
                        navigate(`/applications/${encodeURIComponent(appName)}`)
                    }
                    tooltip={environments.map((environment) => (
                        <StyledName key={environment}>{environment}</StyledName>
                    ))}
                >
                    {pluralize(environments.length, 'environment')}
                </TooltipLink>
            ) : (
                <Typography
                    component='span'
                    variant='inherit'
                    color='text.secondary'
                >
                    Not connected
                </Typography>
            )}
        </TextCell>
    );
};
