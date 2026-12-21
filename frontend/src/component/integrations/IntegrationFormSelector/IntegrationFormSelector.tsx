import type { AddonSchema, AddonTypeSchema } from 'openapi';
import FormTemplate, {
    type FormTemplateLayout,
} from 'component/common/FormTemplate/FormTemplate';
import { useUiFlag } from 'hooks/useUiFlag';
import { IntegrationForm } from '../IntegrationForm/IntegrationForm.tsx';
import { CreateSectionedIntegration } from '../SectionedIntegrationForm/CreateSectionedIntegration.tsx';

interface IIntegrationFormSelectorProps {
    provider?: AddonTypeSchema;
    addon: Omit<AddonSchema, 'id'>;
    loading: boolean;
    editMode: boolean;
    refetchAddons: () => void;
    deprecated: boolean;
    layout?: FormTemplateLayout;
}

export const IntegrationFormSelector = ({
    provider,
    addon,
    loading,
    editMode,
    refetchAddons,
    deprecated,
    layout,
}: IIntegrationFormSelectorProps) => {
    const isSectionedFormEnabled = useUiFlag('sectionedIntegrationForm');

    if (isSectionedFormEnabled && loading) {
        return <FormTemplate loading layout={layout} description='' />;
    }

    if (
        isSectionedFormEnabled &&
        provider?.sections &&
        provider.sections.length > 0
    ) {
        return (
            <CreateSectionedIntegration
                key={provider.name}
                provider={provider}
                addon={addon}
                onSaved={refetchAddons}
                layout={layout}
            />
        );
    }

    return (
        <IntegrationForm
            editMode={editMode}
            provider={provider}
            fetch={refetchAddons}
            addon={addon}
            deprecated={deprecated}
            layout={layout}
        />
    );
};
