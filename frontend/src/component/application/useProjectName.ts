import { useCallback, useMemo } from 'react';
import useProjects from 'hooks/api/getters/useProjects/useProjects';

export const useProjectName = () => {
    const { projects } = useProjects();
    const names = useMemo(
        () => new Map(projects.map(({ id, name }) => [id, name])),
        [projects],
    );

    return useCallback((id: string) => names.get(id) ?? id, [names]);
};
