import useSWR from 'swr';
import { formatApiPath } from 'utils/formatPath';
import handleErrorResponses from '../httpErrorResponseHandler.js';
import type { ProfileSchema } from 'openapi';

export const PROFILE_KEY = formatApiPath('api/admin/user/profile');

export interface IUseProfileOutput {
    profile?: ProfileSchema;
    refetchProfile: () => void;
    loading: boolean;
    error?: Error;
}

export const useProfile = (): IUseProfileOutput => {
    const { data, error, mutate } = useSWR(PROFILE_KEY, fetcher);

    return {
        profile: data,
        loading: !error && !data,
        refetchProfile: () => mutate(),
        error,
    };
};

const fetcher = (path: string) => {
    return fetch(path)
        .then(handleErrorResponses('Profile'))
        .then((res) => res.json());
};
