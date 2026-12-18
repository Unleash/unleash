import type { Tracking } from 'utils/trackingEvents';

export const editRemoteMcpSettingsTracking: Tracking = {
    event: 'remote-mcp',
    type: 'edit-remote-mcp-settings',
};

export const editAllowedClientsTracking: Tracking = {
    event: 'remote-mcp',
    type: 'edit-allowed-clients',
};

export const openRemoteMcpDocsTracking: Tracking = {
    event: 'remote-mcp',
    type: 'open-remote-mcp-docs',
};

export const settingChange = ({
    from,
    to,
}: {
    from: boolean;
    to: boolean;
}): 'enabled' | 'disabled' | 'unchanged' => {
    if (from === to) {
        return 'unchanged';
    }
    return to ? 'enabled' : 'disabled';
};
