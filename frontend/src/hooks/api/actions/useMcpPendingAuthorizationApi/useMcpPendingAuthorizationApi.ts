import useAPI from '../useApi/useApi.js';
import type {
    AnswerMcpPendingAuthorizationSchema,
    McpAuthorizationRedirectSchema,
} from 'openapi';

const ENDPOINT = 'api/admin/mcp/oauth/pending-authorization';

export const useMcpPendingAuthorizationApi = () => {
    const { makeRequest, createRequest } = useAPI({ propagateErrors: true });

    const answerPendingAuthorization = async (
        answer: AnswerMcpPendingAuthorizationSchema,
    ): Promise<McpAuthorizationRedirectSchema> => {
        const req = createRequest(
            ENDPOINT,
            { method: 'POST', body: JSON.stringify(answer) },
            'answerPendingAuthorization',
        );

        const res = await makeRequest(req.caller, req.id);
        return res.json();
    };

    return { answerPendingAuthorization };
};
