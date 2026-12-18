import { fetcher, useApiGetter } from '../useApiGetter/useApiGetter.js';
import { formatApiPath } from 'utils/formatPath';
import type { RemoteMcpAllowedClientsSchema } from 'openapi';

const PATH = 'api/admin/remote-mcp/allowed-clients';

export const useRemoteMcpAllowedClients = () => {
    const { data, refetch, loading, error } =
        useApiGetter<RemoteMcpAllowedClientsSchema>(formatApiPath(PATH), () =>
            fetcher(formatApiPath(PATH), 'Remote MCP allowed clients'),
        );

    return {
        allowedClients: data,
        refetch,
        loading,
        error,
    };
};
