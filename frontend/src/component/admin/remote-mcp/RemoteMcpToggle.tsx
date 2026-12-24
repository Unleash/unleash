import { CopyButton } from 'component/common/CopyButton/CopyButton';
import useUiConfig from 'hooks/api/getters/useUiConfig/useUiConfig';
import { useUiFlag } from 'hooks/useUiFlag';
import { ToggleCard, ToggleCardDescription } from './ToggleCard.tsx';

interface IRemoteMcpToggleProps {
    enabled: boolean;
    onChange: (enabled: boolean) => void;
    disabled?: boolean;
}

export const RemoteMcpToggle = ({
    enabled,
    onChange,
    disabled = false,
}: IRemoteMcpToggleProps) => {
    const {
        uiConfig: { unleashUrl },
    } = useUiConfig();
    const mcpConsentStepEnabled = useUiFlag('mcpConsentStep');

    const mcpUrl = `${unleashUrl}/api/admin/mcp`;

    return (
        <ToggleCard
            title='Enable Remote MCP Server for this instance'
            checked={enabled}
            onChange={onChange}
            disabled={disabled}
        >
            <ToggleCardDescription>
                When enabled, Unleash exposes a Streamable HTTP MCP server at{' '}
                <code>{mcpUrl}</code>{' '}
                <CopyButton value={mcpUrl} title='Copy MCP URL' />
            </ToggleCardDescription>
            <ToggleCardDescription>
                Authentication uses standard Unleash PAT tokens — once enabled,
                users will be able to exchange their current login session for a
                PAT token, valid for{' '}
                {mcpConsentStepEnabled ? 'up to 30 days' : '24h'}.
            </ToggleCardDescription>
        </ToggleCard>
    );
};
