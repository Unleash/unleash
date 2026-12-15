import type { ProjectAccess } from '../../private-project/privateProjectStore.js';

export type ApplicationFlag = {
    name: string;
    project: string;
    yes: number;
    no: number;
    lastSeenAt: Date;
    archived: boolean;
    stale: boolean;
};

export type ApplicationFlagsQuery = {
    environment?: string;
    searchParams?: string[];
    sortBy?: string;
    sortOrder: 'asc' | 'desc';
    limit: number;
    offset: number;
};

export interface IApplicationFlagsReadModel {
    getApplicationFlags(
        appName: string,
        accessibleProjects: ProjectAccess,
        query: ApplicationFlagsQuery,
    ): Promise<{ flags: ApplicationFlag[]; total: number }>;
}
