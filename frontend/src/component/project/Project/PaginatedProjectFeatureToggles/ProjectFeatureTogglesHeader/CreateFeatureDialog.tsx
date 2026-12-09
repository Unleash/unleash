import { CreateFeatureForm } from 'component/feature/CreateFeature/CreateFeatureForm.tsx';

export type CreateFeatureDialogProps = {
    open: boolean;
    onClose: () => void;
    onSuccess?: () => void;
};

export const CreateFeatureDialog = (props: CreateFeatureDialogProps) => {
    if (!props.open) {
        return null;
    }

    return <CreateFeatureForm {...props} />;
};
