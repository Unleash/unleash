import { useState } from 'react';
import { Alert, Box, Button, styled } from '@mui/material';
import Input from 'component/common/Input/Input';
import useToast from 'hooks/useToast';
import { useTracking } from 'hooks/useTracking';
import { useRemoteMcpAllowedClients } from 'hooks/api/getters/useRemoteMcpAllowedClients/useRemoteMcpAllowedClients';
import { useRemoteMcpSettingsApi } from 'hooks/api/actions/useRemoteMcpSettingsApi/useRemoteMcpSettingsApi';
import type { RemoteMcpAllowedClientsSchema } from 'openapi';
import { formatUnknownError } from 'utils/formatUnknownError';
import { ToggleCard, ToggleCardDescription } from './ToggleCard.tsx';
import { editAllowedClientsTracking } from './remoteMcpTracking.ts';

const StyledSection = styled(Box)(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(2),
}));

const StyledFooter = styled('div')(({ theme }) => ({
    display: 'flex',
    justifyContent: 'flex-end',
    gap: theme.spacing(2),
}));

const toRedirectUris = (text: string) =>
    text
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

export const RemoteMcpAllowedClients = () => {
    const { allowedClients, refetch, error } = useRemoteMcpAllowedClients();

    if (allowedClients) {
        return <AllowedClientsForm saved={allowedClients} onSaved={refetch} />;
    }

    return error ? (
        <Alert severity='error'>Could not load the allowed apps.</Alert>
    ) : null;
};

interface IAllowedClientsFormProps {
    saved: RemoteMcpAllowedClientsSchema;
    onSaved: () => void;
}

const AllowedClientsForm = ({ saved, onSaved }: IAllowedClientsFormProps) => {
    const { setRemoteMcpAllowedClients, loading: saving } =
        useRemoteMcpSettingsApi();
    const { setToastData, setToastApiError } = useToast();
    const trackEditAllowedClients = useTracking(editAllowedClientsTracking);
    const savedRedirectUrisText = saved.redirectUris.join('\n');
    const [redirectUrisText, setRedirectUrisText] = useState(
        savedRedirectUrisText,
    );
    const [allowLocalClients, setAllowLocalClients] = useState(
        saved.allowLocalClients,
    );

    const redirectUris = toRedirectUris(redirectUrisText);
    const isDirty =
        redirectUris.join('\n') !== savedRedirectUrisText ||
        allowLocalClients !== saved.allowLocalClients;
    const noClientsAllowed =
        saved.redirectUris.length === 0 && !saved.allowLocalClients;
    const removesClient =
        saved.redirectUris.some((uri) => !redirectUris.includes(uri)) ||
        (saved.allowLocalClients && !allowLocalClients);

    const handleCancel = () => {
        setRedirectUrisText(savedRedirectUrisText);
        setAllowLocalClients(saved.allowLocalClients);
    };

    const handleSave = async () => {
        try {
            await trackEditAllowedClients.mutation(() =>
                setRemoteMcpAllowedClients({ redirectUris, allowLocalClients }),
            );
            setToastData({ type: 'success', text: 'Allowed apps saved' });
            onSaved();
        } catch (error) {
            setToastApiError(formatUnknownError(error));
        }
    };

    return (
        <StyledSection>
            <Alert severity='info'>
                {noClientsAllowed
                    ? 'No apps can use browser login yet. Add an app’s redirect URIs, or allow apps on the user’s own computer, then save.'
                    : 'Only these apps can connect with browser login.'}{' '}
                This list doesn’t block apps that connect with a token, such as
                a personal access token or a service account token.
            </Alert>
            <Input
                label='Redirect URIs'
                description='The addresses an app sends the user back to after they sign in, one per line, such as https://claude.ai/api/mcp/auth_callback. End an address with /* to allow any path under it.'
                value={redirectUrisText}
                onChange={(event) => setRedirectUrisText(event.target.value)}
                disabled={saving}
                style={{ width: '100%' }}
                multiline
                minRows={8}
                maxRows={20}
            />
            <ToggleCard
                title='Allow browser login for apps on the user’s own computer'
                checked={allowLocalClients}
                onChange={setAllowLocalClients}
                disabled={saving}
            >
                <ToggleCardDescription>
                    Lets apps such as Claude Code or Cursor use browser login.
                    They send the user back to localhost, so they can't be
                    listed by address.
                </ToggleCardDescription>
            </ToggleCard>
            {removesClient ? (
                <Alert severity='warning'>
                    You are removing or changing an allowed app. When you save,
                    all MCP tokens in this instance are deleted and everyone has
                    to sign in to the Remote MCP Server again. Personal access
                    tokens that people created themselves and service account
                    tokens keep working.
                </Alert>
            ) : null}
            <StyledFooter>
                <Button onClick={handleCancel} disabled={!isDirty || saving}>
                    Cancel
                </Button>
                <Button
                    variant='contained'
                    onClick={handleSave}
                    disabled={!isDirty || saving}
                >
                    Save allowed apps
                </Button>
            </StyledFooter>
        </StyledSection>
    );
};
