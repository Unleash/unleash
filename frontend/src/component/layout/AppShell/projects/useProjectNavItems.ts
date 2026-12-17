import useUiConfig from 'hooks/api/getters/useUiConfig/useUiConfig';
import { useUiFlag } from 'hooks/useUiFlag';
import type { ProjectPage } from './getProjectPage.ts';

export type ProjectNavItem = { page: ProjectPage; label: string; to: string };

export const useProjectNavItems = (projectId: string) => {
    const { isOss } = useUiConfig();
    const surveysEnabled = useUiFlag('feedbackModule');
    const base = `/projects/${projectId}`;

    const primary: ProjectNavItem[] = [
        { page: 'flags', label: 'Flags', to: base },
        ...(surveysEnabled
            ? [
                  {
                      page: 'surveys' as const,
                      label: 'Surveys',
                      to: `${base}/surveys`,
                  },
              ]
            : []),
        ...(isOss()
            ? []
            : [
                  {
                      page: 'change-requests' as const,
                      label: 'Change requests',
                      to: `${base}/change-requests`,
                  },
              ]),
    ];
    const more: ProjectNavItem[] = [
        {
            page: 'applications',
            label: 'Applications',
            to: `${base}/applications`,
        },
        { page: 'logs', label: 'Event log', to: `${base}/logs` },
        {
            page: 'settings',
            label: 'Configure project',
            to: isOss() ? `${base}/settings/api-access` : `${base}/settings`,
        },
    ];

    return { primary, more };
};
