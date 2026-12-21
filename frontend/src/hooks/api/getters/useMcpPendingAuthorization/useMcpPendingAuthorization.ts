import { fetcher, useApiGetter } from '../useApiGetter/useApiGetter.js';
import { formatApiPath } from 'utils/formatPath';
import type {
    GetMcpPendingAuthorizationParams,
    McpPendingAuthorizationSchema,
} from 'openapi';

export const useMcpPendingAuthorization = (requestId: string) => {
    const params: GetMcpPendingAuthorizationParams = { requestId };
    const path = formatApiPath(
        `api/admin/mcp/oauth/pending-authorization?${new URLSearchParams(params)}`,
    );
    const { data, error } = useApiGetter<McpPendingAuthorizationSchema>(
        path,
        () => fetcher(path, 'MCP sign-in request'),
    );

    return { pendingAuthorization: data, error };
};
