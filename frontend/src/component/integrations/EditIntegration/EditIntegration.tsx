import useAddons from 'hooks/api/getters/useAddons/useAddons';
import { IntegrationFormSelector } from '../IntegrationFormSelector/IntegrationFormSelector.tsx';
import cloneDeep from 'lodash.clonedeep';
import { DEFAULT_DATA } from '../CreateIntegration/CreateIntegration.tsx';
import { useRequiredPathParam } from 'hooks/useRequiredPathParam';
import type { AddonSchema, AddonTypeSchema } from 'openapi';
import type { FormTemplateLayout } from 'component/common/FormTemplate/FormTemplate';

const findProvider = (
    addon: AddonSchema | Omit<AddonSchema, 'id'>,
    providers: AddonTypeSchema[],
) => providers.find((provider) => provider.name === addon?.provider);

type EditIntegrationProps = {
    layout?: FormTemplateLayout;
};

export const EditIntegration = ({ layout }: EditIntegrationProps) => {
    const addonId = useRequiredPathParam('addonId');
    const { providers, addons, refetchAddons, loading } = useAddons();

    const editMode = true;
    const addon = addons.find(
        (addon: AddonSchema) => addon.id === Number(addonId),
    ) || { ...cloneDeep(DEFAULT_DATA) };

    const provider = findProvider(addon, providers);
    const deprecated = !provider || Boolean(provider.deprecated);

    return (
        <IntegrationFormSelector
            editMode={editMode}
            provider={provider}
            loading={loading}
            refetchAddons={refetchAddons}
            addon={addon}
            deprecated={deprecated}
            layout={layout}
        />
    );
};
