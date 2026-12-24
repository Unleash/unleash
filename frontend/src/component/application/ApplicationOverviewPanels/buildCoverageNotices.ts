import { capitalizeFirst } from 'utils/capitalizeFirst';
import {
    ALL_PROJECTS,
    type IApplicationEnvironment,
} from './buildApplicationEnvironments.ts';
import type { INotice } from '../NeedsAttention/NeedsAttention.tsx';

export const buildCoverageNotices = (
    environments: Pick<
        IApplicationEnvironment,
        'name' | 'linked' | 'linkedProjects'
    >[],
    observedProjects: Map<string, string[]>,
    flagsPath: string,
    projectName: (id: string) => string,
): INotice[] =>
    environments.flatMap(({ name, linked, linkedProjects }) => {
        if (!linked || linkedProjects.includes(ALL_PROJECTS)) {
            return [];
        }
        const outside = (observedProjects.get(name) ?? []).filter(
            (project) => !linkedProjects.includes(project),
        );
        if (outside.length === 0) {
            return [];
        }
        return [
            {
                text: `In ${capitalizeFirst(name)} the SDKs ask for flags in projects the linked tokens don't cover: ${outside.map(projectName).join(', ')}`,
                to: `${flagsPath}?environment=${encodeURIComponent(name)}`,
            },
        ];
    });
