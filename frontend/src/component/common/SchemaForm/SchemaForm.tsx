import { type ReactNode, useId } from 'react';
import {
    Box,
    Checkbox,
    FormControlLabel,
    styled,
    Typography,
} from '@mui/material';
import { visuallyHidden } from '@mui/utils';
import Input from 'component/common/Input/Input';
import GeneralSelect from 'component/common/GeneralSelect/GeneralSelect';
import { isNumericSchema, withoutNull } from './schemaMatchers.ts';
import {
    type RootRendererName,
    rootRendererName,
    type SchemaRendererName,
    schemaRendererName,
} from './schemaRenderers.ts';
import type { JsonSchemaProperty } from 'interfaces/jsonSchema';
import {
    SchemaFormArrayField,
    SchemaFormDictionaryField,
} from './SchemaFormCollectionField.tsx';
import { SchemaFieldDescription } from './SchemaFieldDescription.tsx';
import {
    asRecord,
    enumNoneValue,
    toDateTimeInputValue,
    valueFromInput,
} from './schemaFormValues.ts';

const StyledUnsupported = styled('div')(({ theme }) => ({
    padding: theme.spacing(1.5),
    border: `1px dashed ${theme.palette.divider}`,
    borderRadius: theme.shape.borderRadiusMedium,
    color: theme.palette.text.secondary,
    fontSize: theme.typography.body2.fontSize,
}));

const StyledSchemaFormFields = styled('div')(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(2),
}));

const StyledGroup = styled('fieldset')(({ theme }) => ({
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: theme.shape.borderRadiusMedium,
    padding: theme.spacing(2),
    margin: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(2),
}));

const htmlInputType = (schema: JsonSchemaProperty): string => {
    if (isNumericSchema(schema)) return 'number';
    if (schema.format === 'uri') return 'url';
    if (schema.format === 'email') return 'email';
    return 'text';
};

interface ISchemaFormFieldProps {
    name: string;
    schema: JsonSchemaProperty;
    value: unknown;
    onChange: (value: unknown) => void;
    required?: boolean;
    hideLabel?: boolean;
}

export const SchemaFormField = ({
    name,
    schema: declaredSchema,
    value,
    onChange,
    required,
    hideLabel,
}: ISchemaFormFieldProps) => {
    const { schema, emptyValue } = withoutNull(declaredSchema);
    const label = schema.title ?? name;
    const descriptionId = useId();
    const onInputChange = (input: string) =>
        onChange(valueFromInput(declaredSchema, input));

    const rendererName = schemaRendererName(declaredSchema);

    if (!rendererName) {
        return (
            <StyledUnsupported>
                <strong>{label}:</strong> not supported in a form view.
            </StyledUnsupported>
        );
    }

    const renderers: Record<SchemaRendererName, () => ReactNode> = {
        group: () => (
            <StyledGroup>
                <Typography component='legend' variant='subtitle2'>
                    {label}
                </Typography>
                <SchemaFieldDescription description={schema.description} />
                <SchemaFormFields
                    schema={schema}
                    value={asRecord(value)}
                    onChange={onChange}
                />
            </StyledGroup>
        ),
        array: () => (
            <SchemaFormArrayField
                name={name}
                schema={schema}
                value={value}
                onChange={onChange}
            />
        ),
        dictionary: () => (
            <SchemaFormDictionaryField
                name={name}
                schema={schema}
                value={value}
                onChange={onChange}
            />
        ),
        boolean: () => (
            <div>
                <FormControlLabel
                    control={
                        <Checkbox
                            checked={Boolean(value)}
                            disabled={Boolean(schema.readOnly)}
                            slotProps={{
                                input: {
                                    'aria-describedby': schema.description
                                        ? descriptionId
                                        : undefined,
                                },
                            }}
                            onChange={(event) => onChange(event.target.checked)}
                        />
                    }
                    label={
                        hideLabel ? (
                            <Box component='span' sx={visuallyHidden}>
                                {label}
                            </Box>
                        ) : (
                            label
                        )
                    }
                />
                <SchemaFieldDescription
                    id={descriptionId}
                    description={schema.description}
                />
            </div>
        ),
        dateTime: () => (
            <Input
                label={label}
                visuallyHideLabel={hideLabel}
                description={schema.description}
                required={required}
                disabled={Boolean(schema.readOnly)}
                type='datetime-local'
                value={toDateTimeInputValue(value)}
                onChange={(event) => onInputChange(event.target.value)}
                fullWidth
            />
        ),
        enum: () => {
            const enumValues = schema.enum ?? [];
            const enumOptions = enumValues.map((option) => ({
                key: String(option),
                label: String(option) || 'None',
            }));
            const noneValue = enumNoneValue(declaredSchema);
            const options =
                noneValue === '' || (required && emptyValue === undefined)
                    ? enumOptions
                    : [{ key: '', label: 'None' }, ...enumOptions];
            return (
                <GeneralSelect
                    label={label}
                    visuallyHideLabel={hideLabel}
                    description={schema.description}
                    options={options}
                    value={String(value ?? '')}
                    onChange={onInputChange}
                    disabled={Boolean(schema.readOnly)}
                    fullWidth
                />
            );
        },
        text: () => (
            <Input
                label={label}
                visuallyHideLabel={hideLabel}
                description={schema.description}
                required={required}
                disabled={Boolean(schema.readOnly)}
                type={htmlInputType(schema)}
                value={(value as string | number) ?? ''}
                onChange={(event) => onInputChange(event.target.value)}
                fullWidth
                slotProps={{
                    htmlInput: {
                        min: schema.minimum,
                        max: schema.maximum,
                        step: schema.multipleOf,
                        minLength: schema.minLength,
                        maxLength: schema.maxLength,
                        pattern: schema.pattern,
                    },
                }}
            />
        ),
    };

    return renderers[rendererName]();
};

interface ISchemaFormFieldsProps {
    schema: JsonSchemaProperty;
    value: Record<string, unknown>;
    onChange: (value: Record<string, unknown>) => void;
}

export const SchemaFormFields = ({
    schema,
    value,
    onChange,
}: ISchemaFormFieldsProps) => (
    <StyledSchemaFormFields>
        {Object.entries(schema.properties ?? {}).map(
            ([propName, propSchema]) => (
                <SchemaFormField
                    key={propName}
                    name={propName}
                    schema={propSchema}
                    value={value[propName]}
                    required={schema.required?.includes(propName)}
                    onChange={(next) =>
                        onChange({ ...value, [propName]: next })
                    }
                />
            ),
        )}
    </StyledSchemaFormFields>
);

interface ISchemaFormProps {
    schema: JsonSchemaProperty;
    value: unknown;
    onChange: (value: unknown) => void;
}

const rootCollectionNames: Partial<Record<RootRendererName, string>> = {
    array: 'Items',
    dictionary: 'Entries',
};

export const SchemaForm = ({ schema, value, onChange }: ISchemaFormProps) => {
    const rootName = rootRendererName(schema);
    const collectionName = rootName && rootCollectionNames[rootName];
    return collectionName ? (
        <SchemaFormField
            name={collectionName}
            schema={schema}
            value={value}
            onChange={onChange}
        />
    ) : (
        <SchemaFormFields
            schema={schema}
            value={asRecord(value)}
            onChange={onChange}
        />
    );
};
