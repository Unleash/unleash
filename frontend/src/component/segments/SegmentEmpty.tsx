import { styled, Typography } from '@mui/material';
import { Link } from 'react-router';
import { ConditionallyRender } from 'component/common/ConditionallyRender/ConditionallyRender';
import { useCreateSegmentLink } from 'component/segments/hooks/useCreateSegmentLink';

const StyledDiv = styled('div')(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    margin: theme.spacing(6),
    marginLeft: 'auto',
    marginRight: 'auto',
}));

const StyledTypography = styled(Typography)(({ theme }) => ({
    fontSize: theme.fontSizes.mainHeader,
    marginBottom: theme.spacing(2.5),
}));

const StyledParagraph = styled('p')(({ theme }) => ({
    fontSize: theme.fontSizes.smallBody,
    color: theme.palette.text.secondary,
    maxWidth: 515,
    marginBottom: theme.spacing(2.5),
    textAlign: 'center',
}));

const StyledLink = styled(Link)(({ theme }) => ({
    textDecoration: 'none',
    color: theme.palette.primary.main,
    fontWeight: theme.fontWeight.bold,
}));

export const SegmentEmpty = () => {
    const { path, canCreate } = useCreateSegmentLink();

    return (
        <StyledDiv>
            <StyledTypography>No segments yet!</StyledTypography>
            <StyledParagraph>
                Segment makes it easy for you to define who should be exposed to
                your feature. The segment is often a collection of constraints
                and can be reused.
            </StyledParagraph>
            <ConditionallyRender
                condition={canCreate}
                show={
                    <StyledLink to={path}>Create your first segment</StyledLink>
                }
            />
        </StyledDiv>
    );
};
