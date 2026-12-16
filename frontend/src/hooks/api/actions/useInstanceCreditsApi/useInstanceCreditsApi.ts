import { useSWRConfig } from 'swr';
import {
    INSTANCE_CREDITS_KEY,
    type InstanceCredits,
} from 'hooks/api/getters/useInstanceCredits/useInstanceCredits';
import useAPI from '../useApi/useApi.js';

export const useInstanceCreditsApi = () => {
    const { mutate } = useSWRConfig();
    const { makeRequest, createRequest, loading } = useAPI({
        propagateErrors: true,
    });

    const applyCampaignCode = async (code: string): Promise<void> => {
        const req = createRequest(
            'api/instance/credits/campaign',
            { method: 'POST', body: JSON.stringify({ code }) },
            'applyCampaignCode',
        );
        const response = await makeRequest(req.caller, req.id);
        const updatedCredits: InstanceCredits = await response.json();
        await mutate(INSTANCE_CREDITS_KEY, updatedCredits, {
            revalidate: false,
        });
    };

    return { applyCampaignCode, loading };
};
