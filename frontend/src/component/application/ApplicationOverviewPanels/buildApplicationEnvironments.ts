import type { ApiTokenSchema, ApplicationOverviewSchema } from 'openapi';
import type { IEnvironment } from 'interfaces/environments';
import { isTokenExpired } from '../isTokenExpired.ts';

export const ALL_PROJECTS = '*';

export interface IApplicationEnvironment {
    name: string;
    enabled: boolean;
    // an instance, a token or an evaluation there
    used: boolean;
    instanceCount: number;
    lastSeen: string | null;
    sdks: string[];
    // in the last 24 hours
    evaluations: number;
    tokens: ApiTokenSchema[];
    linked: boolean;
    linkedProjects: string[];
}

interface IBuildApplicationEnvironmentsInput {
    overview: Pick<ApplicationOverviewSchema, 'environments'>;
    tokens: ApiTokenSchema[];
    // evaluations in the last 24 hours, by environment name
    evaluations: Map<string, number>;
    environments: Pick<IEnvironment, 'name' | 'sortOrder' | 'enabled'>[];
}

const mergeProjects = (tokens: ApiTokenSchema[]) => {
    const projects = new Set(tokens.flatMap((token) => token.projects));
    return projects.has(ALL_PROJECTS)
        ? [ALL_PROJECTS]
        : [...projects].sort((a, b) => a.localeCompare(b));
};

export const buildApplicationEnvironments = ({
    overview,
    tokens,
    evaluations,
    environments,
}: IBuildApplicationEnvironmentsInput): IApplicationEnvironment[] => {
    const activity = new Map(overview.environments.map((e) => [e.name, e]));
    const tokensByEnvironment = Map.groupBy(
        tokens,
        (token) => token.environment ?? '',
    );
    const known = new Map(environments.map((e) => [e.name, e]));
    const position = (name: string) =>
        known.get(name)?.sortOrder ?? Number.MAX_SAFE_INTEGER;

    return [
        ...new Set([
            ...environments.filter((e) => e.enabled).map((e) => e.name),
            ...activity.keys(),
            ...tokensByEnvironment.keys(),
            ...evaluations.keys(),
        ]),
    ]
        .sort((a, b) => position(a) - position(b) || a.localeCompare(b))
        .map((name) => {
            const environmentTokens = tokensByEnvironment.get(name) ?? [];
            const workingTokens = environmentTokens.filter(
                (token) => !isTokenExpired(token),
            );
            const instanceCount = activity.get(name)?.instanceCount ?? 0;
            const evaluationCount = evaluations.get(name) ?? 0;
            return {
                name,
                enabled: known.get(name)?.enabled ?? false,
                used:
                    instanceCount > 0 ||
                    environmentTokens.length > 0 ||
                    evaluationCount > 0,
                instanceCount,
                lastSeen: activity.get(name)?.lastSeen ?? null,
                sdks: activity.get(name)?.sdks ?? [],
                evaluations: evaluationCount,
                tokens: environmentTokens,
                linked: workingTokens.length > 0,
                linkedProjects: mergeProjects(workingTokens),
            };
        });
};
