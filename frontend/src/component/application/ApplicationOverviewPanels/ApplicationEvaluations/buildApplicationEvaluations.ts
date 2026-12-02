import type { ApplicationEvaluationsSchema } from 'openapi';

const HOUR = 60 * 60 * 1000;
// the API returns hourly buckets up to this far back, daily ones beyond
export const HOURLY_LIMIT = 48;

export interface IApplicationEvaluations {
    total: number;
    series: { timestamp: number; count: number }[];
    environments: { name: string; count: number }[];
}

export const buildApplicationEvaluations = (
    evaluations: ApplicationEvaluationsSchema['evaluations'],
    hoursBack: number,
    now: number = Date.now(),
): IApplicationEvaluations => {
    let total = 0;
    const byEnvironment = new Map<string, number>();
    const byBucket = new Map<number, number>();
    for (const { environment, timestamp, count } of evaluations) {
        total += count;
        byEnvironment.set(
            environment,
            (byEnvironment.get(environment) ?? 0) + count,
        );
        const bucket = new Date(timestamp).getTime();
        byBucket.set(bucket, (byBucket.get(bucket) ?? 0) + count);
    }

    // one point per hour or day up to now, zero where nothing was returned, so
    // the chart drops when the application goes quiet. The points are lined up
    // with a returned bucket, because only the server knows where its days
    // start.
    const series: IApplicationEvaluations['series'] = [];
    const [anchor] = byBucket.keys();
    if (anchor !== undefined) {
        const step = hoursBack <= HOURLY_LIMIT ? HOUR : 24 * HOUR;
        const from = now - hoursBack * HOUR;
        const last = anchor + Math.floor((now - anchor) / step) * step;
        for (let timestamp = last; timestamp >= from; timestamp -= step) {
            series.unshift({ timestamp, count: byBucket.get(timestamp) ?? 0 });
        }
    }

    return {
        total,
        series,
        environments: [...byEnvironment]
            .map(([name, count]) => ({ name, count }))
            .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    };
};
