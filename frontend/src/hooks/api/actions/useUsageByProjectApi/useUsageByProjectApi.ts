import useAPI from '../useApi/useApi.js';

type DateRange = { from: string; to: string };

const saveFile = (file: Blob, fileName: string) => {
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
};

export const useUsageByProjectApi = () => {
    const { loading, makeRequest, createRequest, errors } = useAPI({
        propagateErrors: true,
    });

    const downloadCSV = async ({ from, to }: DateRange) => {
        const requestId = 'downloadCSV';
        const req = createRequest(
            `api/admin/metrics/usage?${new URLSearchParams({ from, to })}`,
            {
                method: 'GET',
                headers: { Accept: 'text/csv' },
            },
            requestId,
        );

        const response = await makeRequest(req.caller, req.id);
        saveFile(await response.blob(), `usage-by-project_${from}_${to}.csv`);
    };

    return {
        downloadCSV,
        errors,
        loading,
    };
};
