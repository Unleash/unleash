import type { FC } from 'react';
import { useParams } from 'react-router';
import NotFound from 'component/common/NotFound/NotFound';
import {
    JIRA_INFO,
    JiraIntegration,
} from './JiraIntegration/JiraIntegration.tsx';
import {
    EDGE_INFO,
    EdgeIntegration,
} from './EdgeIntegration/EdgeIntegration.tsx';

type ViewIntegrationPage = {
    displayName: string;
    Page: FC;
};

const viewIntegrationPages = new Map<string, ViewIntegrationPage>([
    ['jira', { displayName: JIRA_INFO.displayName, Page: JiraIntegration }],
    ['edge', { displayName: EDGE_INFO.displayName, Page: EdgeIntegration }],
]);

const findViewIntegrationPage = (
    providerId?: string,
): ViewIntegrationPage | undefined =>
    providerId ? viewIntegrationPages.get(providerId) : undefined;

export const getViewIntegrationName = (
    providerId?: string,
): string | undefined => findViewIntegrationPage(providerId)?.displayName;

type IViewIntegrationProps = {};

export const ViewIntegration: FC<IViewIntegrationProps> = () => {
    const { providerId } = useParams<{ providerId: string }>();
    const integration = findViewIntegrationPage(providerId);

    return integration ? <integration.Page /> : <NotFound />;
};
