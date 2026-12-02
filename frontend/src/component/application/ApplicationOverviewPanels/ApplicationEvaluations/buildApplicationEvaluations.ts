import type { ApplicationEvaluationsSchema } from 'openapi';

export interface IApplicationEvaluations {
    total: number;
    environments: { name: string; count: number }[];
}

export const buildApplicationEvaluations = (
    evaluations: ApplicationEvaluationsSchema['evaluations'],
): IApplicationEvaluations => {
    let total = 0;
    const byEnvironment = new Map<string, number>();
    for (const { environment, count } of evaluations) {
        total += count;
        byEnvironment.set(
            environment,
            (byEnvironment.get(environment) ?? 0) + count,
        );
    }

    return {
        total,
        environments: [...byEnvironment]
            .map(([name, count]) => ({ name, count }))
            .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    };
};
