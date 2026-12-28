import type { IntegrationFormValues } from './integrationSections.ts';

interface IIntegrationApiCodeOptions {
    method: 'POST' | 'PUT';
    url: string;
    payload: IntegrationFormValues;
}

export const formatIntegrationApiCode = ({
    method,
    url,
    payload,
}: IIntegrationApiCodeOptions): string => `curl --location --request ${method} '${url}' \\
        --header 'Authorization: INSERT_API_KEY' \\
        --header 'Content-Type: application/json' \\
        --data-raw '${JSON.stringify(payload, undefined, 2)}'`;
