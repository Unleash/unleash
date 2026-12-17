import { useMemo } from 'react';
import {
    createColumnHelper,
    getCoreRowModel,
    useReactTable,
} from '@tanstack/react-table';
import NotFound from 'component/common/NotFound/NotFound';
import { PageContent } from 'component/common/PageContent/PageContent';
import { PageHeader } from 'component/common/PageHeader/PageHeader';
import { PaginatedTable, TablePlaceholder } from 'component/common/Table';
import { LinkCell } from 'component/common/Table/cells/LinkCell/LinkCell';
import { useFeatureSearch } from 'hooks/api/getters/useFeatureSearch/useFeatureSearch';
import { useProjectOverviewNameOrId } from 'hooks/api/getters/useProjectOverview/useProjectOverview';
import { usePageTitle } from 'hooks/usePageTitle';
import { useRequiredPathParam } from 'hooks/useRequiredPathParam';
import { useUiFlag } from 'hooks/useUiFlag';
import type { FeatureSearchResponseSchema } from 'openapi';
import { SURVEY_TAG } from '../survey.ts';

const SURVEYS_LIMIT = '100';

const columnHelper = createColumnHelper<FeatureSearchResponseSchema>();

export const ProjectSurveys = () => {
    const feedbackModuleEnabled = useUiFlag('feedbackModule');
    const projectId = useRequiredPathParam('projectId');
    const projectName = useProjectOverviewNameOrId(projectId);
    usePageTitle(`Surveys – ${projectName}`);

    const { features, loading } = useFeatureSearch({
        project: `IS:${projectId}`,
        tag: `INCLUDE:${SURVEY_TAG.type}:${SURVEY_TAG.value}`,
        sortBy: 'name',
        sortOrder: 'asc',
        limit: SURVEYS_LIMIT,
    });

    const columns = useMemo(
        () => [
            columnHelper.accessor('name', {
                header: 'Survey',
                cell: ({ getValue }) => (
                    <LinkCell
                        title={getValue()}
                        to={`/projects/${projectId}/features/${getValue()}`}
                    />
                ),
            }),
        ],
        [projectId],
    );

    const table = useReactTable({
        columns,
        data: features,
        getCoreRowModel: getCoreRowModel(),
        enableSorting: false,
    });

    if (!feedbackModuleEnabled) {
        return <NotFound />;
    }

    return (
        <PageContent
            header={<PageHeader title='Surveys' />}
            isLoading={loading}
        >
            <PaginatedTable tableInstance={table} />
            {!loading && features.length === 0 ? (
                <TablePlaceholder>
                    No surveys in this project yet.
                </TablePlaceholder>
            ) : null}
        </PageContent>
    );
};
