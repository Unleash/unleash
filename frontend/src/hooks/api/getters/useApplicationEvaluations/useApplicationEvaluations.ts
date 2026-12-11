import useSWR from 'swr';
import { formatApiPath } from 'utils/formatPath';
import handleErrorResponses from '../httpErrorResponseHandler.js';
import type { ApplicationEvaluationsSchema } from 'openapi';

const noEvaluations: ApplicationEvaluationsSchema['evaluations'] = [];

export const useApplicationEvaluations = (
    application: string,
    hoursBack: number,
) => {
    const path = formatApiPath(
        `api/admin/client-metrics/applications/${encodeURIComponent(application)}?hoursBack=${hoursBack}`,
    );
    // hourly and daily numbers: not worth a query each time the tab gets focus.
    // The numbers of the previous period stay up while another one loads.
    const { data, error } = useSWR<ApplicationEvaluationsSchema>(
        path,
        fetcher,
        { revalidateOnFocus: false, keepPreviousData: true },
    );

    return {
        evaluations: data?.evaluations ?? noEvaluations,
        error,
        loading: !error && !data,
    };
};

const fetcher = async (path: string): Promise<ApplicationEvaluationsSchema> => {
    const res = await fetch(path).then(
        handleErrorResponses('Application evaluations'),
    );
    return res.json();
};
