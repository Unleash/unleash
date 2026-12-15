import type React from 'react';
import { useState } from 'react';
import {
    Alert,
    Divider,
    styled,
    type Theme,
    ToggleButton,
    ToggleButtonGroup,
    Tooltip,
} from '@mui/material';
import Input from 'component/common/Input/Input.tsx';
import { SchemaForm } from 'component/common/SchemaForm/SchemaForm.tsx';
import {
    type RootJsonType,
    rootJsonTypeOf,
} from 'component/common/SchemaForm/schemaMatchers.ts';
import { isSchemaRenderable } from 'component/common/SchemaForm/schemaRenderers.ts';
import { isPlainObject } from 'utils/plainObject';
import type { IPayload } from 'interfaces/featureToggle.ts';
import type { JsonSchemaProperty } from 'interfaces/jsonSchema.ts';
import { useTracking } from 'hooks/useTracking';
import { toggleVariantPayloadEditModeTracking } from 'component/feature/FeatureView/FeatureOverview/PayloadSchema/payloadSchemaTracking.ts';
import JSONEditor from 'component/common/JSONEditor/JSONEditor.tsx';
import { FormatJSONButton } from 'component/common/JSONEditor/FormatJSONButton.tsx';
import type { EditorStyle } from 'component/common/JSONEditor/editorStyle.ts';
import type { JSONEditorProps } from 'component/common/JSONEditor/types.ts';

const Field = styled('div')(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(1),
}));

const fieldLabelStyles = ({ theme }: { theme: Theme }) => ({
    fontSize: theme.typography.body2.fontSize,
    fontWeight: theme.typography.fontWeightBold,
    color: theme.palette.text.primary,
});

const FieldLabel = styled('label')(fieldLabelStyles);
const FieldLabelText = styled('span')(fieldLabelStyles);

const FieldLabelGroup = styled('div')(({ theme }) => ({
    display: 'flex',
    alignItems: 'baseline',
    gap: theme.spacing(1.5),
}));

const FieldLabelHint = styled('span')(({ theme }) => ({
    fontSize: theme.typography.caption.fontSize,
    color: theme.palette.text.secondary,
}));

const PayloadEditorContainer = styled('div')(({ theme }) => ({
    marginTop: theme.spacing(1.5),
    backgroundColor: theme.palette.background.paper,
    borderRadius: theme.shape.borderRadiusMedium,
    border: `1px solid ${theme.palette.divider}`,
}));

const PayloadEditorHeader = styled('div')(({ theme }) => ({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: theme.spacing(1.5, 2),
}));

const PayloadFormBody = styled('div')(({ theme }) => ({
    padding: theme.spacing(2),
}));

const PayloadEditorBox = ({
    header,
    children,
}: {
    header: React.ReactNode;
    children: React.ReactNode;
}) => (
    <Field>
        <PayloadEditorContainer>
            <PayloadEditorHeader>{header}</PayloadEditorHeader>
            <Divider />
            {children}
        </PayloadEditorContainer>
    </Field>
);

const inputLikeEditorSx = (theme: Theme) => ({
    minHeight: theme.spacing(10),
    borderRadius: 1,
    padding: theme.spacing(1),
});

const ValueInput = styled(Input)({
    width: '100%',
    '& textarea': {
        resize: 'vertical',
    },
});

const CompactToggleButton = styled(ToggleButton)(({ theme }) => ({
    padding: theme.spacing(0.25, 1),
    lineHeight: 1.5,
}));

const rootJsonTypes: Record<
    RootJsonType,
    { empty: string; matches: (value: unknown) => boolean }
> = {
    object: { empty: '{}', matches: isPlainObject },
    array: { empty: '[]', matches: Array.isArray },
};

const parsedJson = (json: string): unknown => {
    try {
        return JSON.parse(json);
    } catch {
        return undefined;
    }
};

const jsonFormValueFor = (
    payload: IPayload,
    rootJsonType: RootJsonType,
): unknown => {
    if (payload.type !== 'json') return undefined;
    const { empty, matches } = rootJsonTypes[rootJsonType];
    const value = parsedJson(payload.value.trim() || empty);
    return matches(value) ? value : undefined;
};

type JsonEditMode = 'form' | 'json';

const formOptionDisabledReason = (
    renderableSchema: JsonSchemaProperty | undefined,
    jsonFormValue: unknown,
    rootJsonType: RootJsonType,
): string | undefined => {
    if (!renderableSchema) {
        return "This schema uses features the form view doesn't support yet";
    }
    if (jsonFormValue === undefined) {
        return `The value must be a valid JSON ${rootJsonType} to edit it as a form`;
    }
    return undefined;
};

interface JsonEditModeToggleProps {
    value: JsonEditMode;
    onChange: (value: JsonEditMode) => void;
    formOptionDisabledReason?: string;
}

const JsonEditModeToggle = ({
    value,
    onChange,
    formOptionDisabledReason,
}: JsonEditModeToggleProps) => (
    <ToggleButtonGroup
        size='small'
        color='primary'
        value={value}
        exclusive
        onChange={(_event, next) => {
            if (next !== null) {
                onChange(next);
            }
        }}
    >
        <Tooltip arrow title={formOptionDisabledReason ?? ''}>
            <span>
                <CompactToggleButton
                    value='form'
                    disabled={Boolean(formOptionDisabledReason)}
                >
                    Form
                </CompactToggleButton>
            </span>
        </Tooltip>
        <CompactToggleButton value='json'>JSON</CompactToggleButton>
    </ToggleButtonGroup>
);

const actionsSx = (theme: Theme) => ({
    top: theme.spacing(1.5),
    right: theme.spacing(2),
});

const compactFormatButtonSx = (theme: Theme) => ({
    padding: theme.spacing(0, 1),
    minWidth: 0,
    fontSize: theme.typography.body2.fontSize,
});

interface PayloadJsonEditorProps {
    id: string;
    labelId: string;
    autoFocus?: boolean;
    value: IPayload;
    onChange: (payload: IPayload) => void;
    editorStyle?: EditorStyle;
    error?: string;
    slotProps?: JSONEditorProps['slotProps'];
}

const PayloadJsonEditor = ({
    id,
    labelId,
    autoFocus,
    value,
    onChange,
    editorStyle,
    error,
    slotProps,
}: PayloadJsonEditorProps) => (
    <JSONEditor
        id={id}
        aria-labelledby={labelId}
        autoFocus={autoFocus}
        content={{ text: value.value }}
        placeholder='{"cta" : "Start free trial"}'
        editorStyle={editorStyle}
        validationError={error}
        actions={
            <FormatJSONButton
                size='small'
                startIcon={null}
                sx={compactFormatButtonSx}
            />
        }
        slotProps={{ ...slotProps, actions: { sx: actionsSx } }}
        onChange={(text) => {
            onChange({
                ...value,
                value: text,
            });
        }}
    />
);

interface PayloadValueFieldProps {
    value: IPayload;
    onChange: (payload: IPayload) => void;
    payloadSchema?: JsonSchemaProperty;
    id: string;
    autoFocusJsonEditor?: boolean;
    error?: string;
    onBlur: () => void;
}

export const PayloadValueField = ({
    value,
    onChange,
    payloadSchema,
    id,
    autoFocusJsonEditor,
    error,
    onBlur,
}: PayloadValueFieldProps) => {
    const renderableSchema =
        payloadSchema && isSchemaRenderable(payloadSchema)
            ? payloadSchema
            : undefined;
    const rootJsonType =
        (payloadSchema && rootJsonTypeOf(payloadSchema)) ?? 'object';
    const jsonFormValue = jsonFormValueFor(value, rootJsonType);

    const [jsonEditMode, setJsonEditMode] = useState<JsonEditMode>(
        renderableSchema ? 'form' : 'json',
    );
    const trackToggleEditMode = useTracking(
        toggleVariantPayloadEditModeTracking,
    );
    const changeJsonEditMode = (next: JsonEditMode) => {
        trackToggleEditMode('succeeded', { newState: next });
        setJsonEditMode(next);
    };
    const labelId = `${id}-label`;
    const hintId = `${id}-hint`;
    const errorId = `${id}-error`;

    if (
        jsonEditMode === 'form' &&
        value.type === 'json' &&
        !(renderableSchema && jsonFormValue)
    ) {
        setJsonEditMode('json');
    }

    if (jsonEditMode === 'form' && renderableSchema && jsonFormValue) {
        return (
            <PayloadEditorBox
                header={
                    <>
                        <FieldLabelGroup>
                            <FieldLabelText id={labelId}>Value</FieldLabelText>
                            <FieldLabelHint id={hintId}>
                                Based on the flag's schema
                            </FieldLabelHint>
                        </FieldLabelGroup>
                        <JsonEditModeToggle
                            value='form'
                            onChange={changeJsonEditMode}
                        />
                    </>
                }
            >
                <PayloadFormBody
                    id={id}
                    tabIndex={-1}
                    role='group'
                    aria-labelledby={labelId}
                    aria-describedby={error ? `${hintId} ${errorId}` : hintId}
                >
                    {error ? (
                        <Alert id={errorId} severity='error' sx={{ mb: 2 }}>
                            {error}
                        </Alert>
                    ) : null}
                    <SchemaForm
                        schema={renderableSchema}
                        value={jsonFormValue}
                        onChange={(next) =>
                            onChange({
                                ...value,
                                value: JSON.stringify(next, null, 2),
                            })
                        }
                    />
                </PayloadFormBody>
            </PayloadEditorBox>
        );
    }

    if (payloadSchema && value.type === 'json') {
        return (
            <PayloadEditorBox
                header={
                    <>
                        <FieldLabel id={labelId} htmlFor={id}>
                            Value
                        </FieldLabel>
                        <JsonEditModeToggle
                            value='json'
                            onChange={changeJsonEditMode}
                            formOptionDisabledReason={formOptionDisabledReason(
                                renderableSchema,
                                jsonFormValue,
                                rootJsonType,
                            )}
                        />
                    </>
                }
            >
                <PayloadJsonEditor
                    id={id}
                    labelId={labelId}
                    autoFocus={autoFocusJsonEditor}
                    value={value}
                    onChange={onChange}
                    editorStyle='embedded'
                    error={error}
                    slotProps={{ input: { sx: inputLikeEditorSx } }}
                />
            </PayloadEditorBox>
        );
    }

    if (value.type === 'json') {
        return (
            <Field>
                <FieldLabel id={labelId} htmlFor={id}>
                    Value
                </FieldLabel>
                <PayloadJsonEditor
                    id={id}
                    labelId={labelId}
                    autoFocus={autoFocusJsonEditor}
                    value={value}
                    onChange={onChange}
                    error={error}
                    slotProps={{ input: { sx: inputLikeEditorSx } }}
                />
            </Field>
        );
    }

    return (
        <ValueInput
            id={id}
            label='Value'
            multiline
            minRows={3}
            maxRows={14}
            value={value.value}
            onChange={(e) => onChange({ ...value, value: e.target.value })}
            onBlur={onBlur}
            error={Boolean(error)}
            errorText={error}
        />
    );
};
