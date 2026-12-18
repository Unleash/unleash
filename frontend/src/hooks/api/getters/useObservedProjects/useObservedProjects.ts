import { useMemo } from 'react';
import useSWR from 'swr';
import { formatApiPath } from 'utils/formatPath';
import type { ApplicationFlagsSchema } from 'openapi';
import { fetcher } from '../useApiGetter/useApiGetter.js';

const observedProjects = async (appName: string, environment: string) => {
    const { flags }: ApplicationFlagsSchema = await fetcher(
        formatApiPath(
            `api/admin/metrics/applications/${encodeURIComponent(appName)}/flags?environment=${encodeURIComponent(environment)}&limit=100&sortBy=total&sortOrder=desc`,
        ),
        'Application flags',
    );
    const projects = [...new Set(flags.map((flag) => flag.project))].sort();
    return [environment, projects] as const;
};

export const useObservedProjects = (
    appName: string,
    environments: string[],
) => {
    const { data, error } = useSWR(
        environments.length > 0
            ? ['application-observed-projects', appName, ...environments]
            : null,
        async () => {
            const read = await Promise.allSettled(
                environments.map((environment) =>
                    observedProjects(appName, environment),
                ),
            );
            return read.flatMap((result) =>
                result.status === 'fulfilled' ? [result.value] : [],
            );
        },
        { revalidateOnFocus: false },
    );
    const projectsByEnvironment = useMemo(
        () => new Map<string, string[]>(data),
        [data],
    );

    return {
        projectsByEnvironment,
        loading: environments.length > 0 && !data && !error,
    };
};
