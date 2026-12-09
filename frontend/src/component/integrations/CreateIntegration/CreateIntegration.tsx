import useAddons from 'hooks/api/getters/useAddons/useAddons';
import { IntegrationFormSelector } from '../IntegrationFormSelector/IntegrationFormSelector.tsx';
import cloneDeep from 'lodash.clonedeep';
import { useRequiredPathParam } from 'hooks/useRequiredPathParam';
import { useOptionalPathParam } from 'hooks/useOptionalPathParam';
import type { AddonSchema } from 'openapi';
import type { FormTemplateLayout } from 'component/common/FormTemplate/FormTemplate';

export const DEFAULT_DATA: Omit<AddonSchema, 'id'> = {
    provider: '',
    description: '',
    enabled: true,
    parameters: {},
    events: [],
    projects: [],
    environments: [],
};

type CreateIntegrationProps = {
    layout?: FormTemplateLayout;
};

export const CreateIntegration = ({ layout }: CreateIntegrationProps) => {
    const providerId = useRequiredPathParam('providerId');
    const projectId = useOptionalPathParam('projectId');
    const { providers, refetchAddons, loading } = useAddons();

    const editMode = false;
    const provider = providers.find(
        (providerItem: any) => providerItem.name === providerId,
    );

    const defaultAddon = {
        ...cloneDeep(DEFAULT_DATA),
        provider: provider ? provider.name : '',
        // In a project the selector is hidden, so scope the new integration here.
        projects: projectId ? [projectId] : [],
    };
    const deprecated = !provider || Boolean(provider.deprecated);

    return (
        <IntegrationFormSelector
            editMode={editMode}
            provider={provider}
            loading={loading}
            refetchAddons={refetchAddons}
            addon={defaultAddon}
            deprecated={deprecated}
            layout={layout}
        />
    );
};
