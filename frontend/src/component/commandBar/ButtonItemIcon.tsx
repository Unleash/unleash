import { IconRenderer } from 'component/layout/MainLayout/NavigationSidebar/IconRenderer';
import InsightsIcon from '@mui/icons-material/Insights';
import PlaygroundIcon from '@mui/icons-material/AutoFixNormal';
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined';
import { ProjectIcon } from 'component/common/ProjectIcon/ProjectIcon';
import { useNewNavigation } from 'hooks/useNewNavigation';
import { appNavigationLinks } from 'component/layout/AppShell/sidebar/appNavigationLinks';

export const ButtonItemIcon = ({ path }: { path: string }) => {
    const newNavigation = useNewNavigation().navigation === 'new';

    if (newNavigation && path === appNavigationLinks.home.to) {
        return <HomeOutlinedIcon />;
    }
    if (path === '/projects') {
        return <ProjectIcon />;
    }
    if (path === '/playground') {
        return <PlaygroundIcon />;
    }
    if (path === '/insights') {
        return <InsightsIcon />;
    }

    return <IconRenderer path={path} />;
};
