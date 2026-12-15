import type { ApplicationFlagsSchema } from 'openapi';
import { createPaginatedHook } from '../usePaginatedData/usePaginatedData.js';

const usePaginatedApplicationFlags =
    createPaginatedHook<ApplicationFlagsSchema>({
        flags: [],
        total: 0,
        limit: 0,
        offset: 0,
    });

export const useApplicationFlags = (
    appName: string,
    params: Record<string, string | number | null | undefined>,
) =>
    usePaginatedApplicationFlags(
        params,
        `api/admin/metrics/applications/${encodeURIComponent(appName)}/flags?`,
        // hourly numbers: not worth a query each time the tab gets focus
        { revalidateOnFocus: false },
    );
