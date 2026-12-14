import { formatApiPath } from 'utils/formatPath';
import type { SlackAppChannelsSchema } from 'openapi';
import handleErrorResponses from '../httpErrorResponseHandler.js';
import { useConditionalSWR } from '../useConditionalSWR/useConditionalSWR.js';

const PATH = 'api/admin/integrations/slack-app';

const fallback: SlackAppChannelsSchema = { channels: [] };

// Channel lists come from Slack, so don't refetch them every time the window regains focus.
const options = { revalidateOnFocus: false };

const toResult = ({
    data,
    error,
    isLoading,
}: {
    data?: SlackAppChannelsSchema;
    error?: Error;
    isLoading: boolean;
}) => ({
    channels: data?.channels ?? [],
    error,
    loading: isLoading,
});

export const useSlackAppIntegrationChannels = (integrationId?: number) => {
    const path = `${PATH}/${integrationId}/token-channels`;
    const fetcher = () =>
        fetch(formatApiPath(path))
            .then(handleErrorResponses('Slack channels'))
            .then((res) => res.json());

    return toResult(
        useConditionalSWR<SlackAppChannelsSchema>(
            Boolean(integrationId),
            fallback,
            path,
            fetcher,
            options,
        ),
    );
};

export const useSlackAppTokenChannels = (
    accessToken?: string,
    projectId?: string,
) => {
    const path = `${PATH}/token-channels`;
    const fetcher = () =>
        fetch(formatApiPath(path), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ accessToken, projectId }),
        })
            .then(handleErrorResponses('Slack channels'))
            .then((res) => res.json());

    return toResult(
        useConditionalSWR<SlackAppChannelsSchema>(
            Boolean(accessToken),
            fallback,
            [path, accessToken, projectId],
            fetcher,
            options,
        ),
    );
};
