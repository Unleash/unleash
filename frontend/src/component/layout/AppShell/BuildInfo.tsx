import type { FC } from 'react';
import { styled } from '@mui/material';
import useUiConfig from 'hooks/api/getters/useUiConfig/useUiConfig';
import { formatCurrentVersion, formatEdition } from 'utils/formatVersion';
import { CONTENT_MAX_WIDTH } from './appShellStyles.ts';

const StyledFooter = styled('footer')(({ theme }) => ({
    textAlign: 'right',
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
    margin: '0 auto',
    padding: theme.spacing(0, 3, 3),
    [theme.breakpoints.down('md')]: {
        padding: theme.spacing(0, 2, 3),
    },
    fontSize: theme.fontSizes.smallerBody,
    color: theme.palette.text.secondary,
}));

const StyledEdition = styled('span')(({ theme }) => ({
    fontWeight: theme.fontWeight.bold,
}));

export const BuildInfo: FC = () => {
    const { uiConfig } = useUiConfig();
    const { version, buildNumber } = formatCurrentVersion(uiConfig);
    const instanceId = uiConfig.versionInfo?.instanceId;

    return (
        <StyledFooter>
            <StyledEdition>{formatEdition(uiConfig)}</StyledEdition>{' '}
            {buildNumber ? `build ${buildNumber}` : version}
            {instanceId ? ` · ${instanceId}` : null}
        </StyledFooter>
    );
};
