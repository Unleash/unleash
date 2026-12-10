import { Typography } from '@mui/material';
import type { AddonParameterSchema, AddonSchema } from 'openapi';
import type { ChangeEventHandler, ReactNode } from 'react';
import { styled } from '@mui/material';
import { Markdown } from 'component/common/Markdown/Markdown';
import Input from 'component/common/Input/Input';
import { MASKED_VALUE } from 'component/integrations/maskedValue';

const resolveType = ({ type = 'text', sensitive = false }, value: string) => {
    if (sensitive && value === MASKED_VALUE) {
        return 'text';
    }
    if (type === 'textfield') {
        return 'text';
    }
    return type;
};

export interface IIntegrationParameterTextFieldProps {
    parametersErrors: Record<string, string>;
    definition: AddonParameterSchema;
    setParameterValue: (param: string) => ChangeEventHandler<HTMLInputElement>;
    config: Pick<AddonSchema, 'parameters'>;
    description?: ReactNode;
}

const StyledInput = styled(Input)({
    width: '100%',
});

interface IParameterHelperTextProps {
    description?: string;
    error?: string;
}

const ParameterHelperText = ({
    description,
    error,
}: IParameterHelperTextProps) => (
    <>
        {description ? <Markdown>{description}</Markdown> : null}
        {error ? <p>{error}</p> : null}
    </>
);

export const IntegrationParameterTextField = ({
    definition,
    config,
    parametersErrors,
    setParameterValue,
    description,
}: IIntegrationParameterTextFieldProps) => {
    const value = config.parameters[definition?.name] || '';
    const type = resolveType(
        definition,
        typeof value === 'string' ? value : '',
    );
    const error = parametersErrors[definition.name];
    const isMasked = definition.sensitive && value === MASKED_VALUE;
    const maskedValueError = isMasked ? error : undefined;

    return (
        <StyledInput
            size='large'
            minRows={definition.type === 'textfield' ? 5 : 0}
            multiline={definition.type === 'textfield'}
            type={type}
            label={
                <>
                    {definition.displayName}
                    {definition.required ? (
                        <Typography component='span'>*</Typography>
                    ) : null}
                </>
            }
            name={definition.name}
            placeholder={definition.placeholder || ''}
            slotProps={{
                inputLabel: {
                    shrink: true,
                },
                formHelperText: {
                    component: 'div',
                },
            }}
            value={typeof value === 'string' ? value : ''}
            error={Boolean(error)}
            onChange={setParameterValue(definition.name)}
            description={description}
            helperText={
                description ? (
                    error
                ) : (
                    <ParameterHelperText
                        description={definition.description}
                        error={maskedValueError}
                    />
                )
            }
        />
    );
};
