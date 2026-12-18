import useAPI from '../useApi/useApi.js';
import type { RemoteMcpSettings } from 'hooks/api/getters/useRemoteMcpSettings/useRemoteMcpSettings';
import type { SetRemoteMcpAllowedClientsSchema } from 'openapi';

const ENDPOINT = 'api/admin/remote-mcp/settings';
const ALLOWED_CLIENTS_ENDPOINT = 'api/admin/remote-mcp/allowed-clients';

export const useRemoteMcpSettingsApi = () => {
    const { loading, makeRequest, createRequest, errors } = useAPI({
        propagateErrors: true,
    });

    const setRemoteMcpSettings = async (
        settings: RemoteMcpSettings,
    ): Promise<void> => {
        const req = createRequest(
            ENDPOINT,
            {
                method: 'POST',
                body: JSON.stringify(settings),
            },
            'setRemoteMcpSettings',
        );

        await makeRequest(req.caller, req.id);
    };

    const setRemoteMcpAllowedClients = async (
        allowedClients: SetRemoteMcpAllowedClientsSchema,
    ): Promise<void> => {
        const req = createRequest(
            ALLOWED_CLIENTS_ENDPOINT,
            {
                method: 'POST',
                body: JSON.stringify(allowedClients),
            },
            'setRemoteMcpAllowedClients',
        );

        await makeRequest(req.caller, req.id);
    };

    return {
        setRemoteMcpSettings,
        setRemoteMcpAllowedClients,
        errors,
        loading,
    };
};
