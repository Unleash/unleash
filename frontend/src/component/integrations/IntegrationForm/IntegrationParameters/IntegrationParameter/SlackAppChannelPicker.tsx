import { useEffect, useId, useMemo, useState } from 'react';
import { Autocomplete, TextField } from '@mui/material';
import type { AddonParameterSchema, AddonSchema } from 'openapi';
import { FormGroup } from 'component/common/FormGroup/FormGroup';
import { MarkdownHelpText } from '../../IntegrationForm.styles';
import {
    useSlackAppIntegrationChannels,
    useSlackAppTokenChannels,
} from 'hooks/api/getters/useSlackAppChannels/useSlackAppChannels';
import { useDebouncedCallback } from 'hooks/useDebouncedCallback';
import { useOptionalPathParam } from 'hooks/useOptionalPathParam';

const ACCESS_TOKEN_PARAMETER = 'accessToken';

const unique = (channels: string[]): string[] => [
    ...new Set(channels.map((channel) => channel.trim()).filter(Boolean)),
];

export const normalizeChannels = (channels: string[]): string[] =>
    unique(channels.flatMap((channel) => channel.split(',')));

export const toSelectedChannels = (value: unknown): string[] =>
    typeof value === 'string' ? normalizeChannels([value]) : [];

export const toDefaultChannels = (channels: string[]): string =>
    normalizeChannels(channels).join(', ');

export const toChannels = (value: unknown): string[] =>
    Array.isArray(value)
        ? unique(
              value.filter(
                  (channel): channel is string => typeof channel === 'string',
              ),
          ).sort((a, b) => a.localeCompare(b))
        : [];

// A saved integration lists channels with its stored token; a new one needs the token typed into the form.
const useAvailableChannels = (config: AddonSchema) => {
    const accessToken = config.parameters?.[ACCESS_TOKEN_PARAMETER];
    const typedToken =
        !config.id && typeof accessToken === 'string' ? accessToken : '';

    const [debouncedToken, setDebouncedToken] = useState(typedToken);
    const updateToken = useDebouncedCallback(setDebouncedToken, 500);
    useEffect(() => {
        updateToken(typedToken);
    }, [typedToken, updateToken]);

    const saved = useSlackAppIntegrationChannels(config.id);
    const projectId = useOptionalPathParam('projectId');
    const typed = useSlackAppTokenChannels(debouncedToken, projectId);
    const { channels, loading } = config.id ? saved : typed;

    return {
        channels: useMemo(() => toChannels(channels), [channels]),
        loading,
    };
};

export interface ISlackAppChannelEditorProps {
    definition: AddonParameterSchema;
    channels: string[];
    loading: boolean;
    value: string[];
    error?: string;
    onChange: (value: string[]) => void;
}

export const SlackAppChannelEditor = ({
    definition,
    channels,
    loading,
    value,
    error,
    onChange,
}: ISlackAppChannelEditorProps) => {
    const inputId = useId();

    return (
        <FormGroup variant='nested' title={definition.displayName}>
            <MarkdownHelpText sx={{ mb: 0 }}>
                {definition.description}
            </MarkdownHelpText>
            <Autocomplete
                id={inputId}
                multiple
                freeSolo
                size='large'
                fullWidth
                options={channels}
                loading={loading}
                value={value}
                onChange={(_, next) => onChange(normalizeChannels(next))}
                renderInput={(params) => (
                    <TextField
                        {...params}
                        error={Boolean(error)}
                        slotProps={{
                            ...params.slotProps,
                            htmlInput: {
                                ...params.slotProps.htmlInput,
                                'aria-label': definition.displayName,
                            },
                        }}
                        helperText={error}
                        placeholder={
                            value.length ? undefined : 'Select or type channels'
                        }
                    />
                )}
            />
        </FormGroup>
    );
};

export interface ISlackAppChannelPickerProps {
    parametersErrors: Record<string, string>;
    definition: AddonParameterSchema;
    config: AddonSchema;
    setStructuredParameter: (param: string) => (value: unknown) => void;
}

export const SlackAppChannelPicker = ({
    definition,
    config,
    parametersErrors,
    setStructuredParameter,
}: ISlackAppChannelPickerProps) => {
    const { channels, loading } = useAvailableChannels(config);

    const stored = config.parameters?.[definition.name];
    const value = useMemo(() => toSelectedChannels(stored), [stored]);

    const onChange = (next: string[]) => {
        setStructuredParameter(definition.name)(toDefaultChannels(next));
    };

    return (
        <SlackAppChannelEditor
            definition={definition}
            channels={channels}
            loading={loading}
            value={value}
            error={parametersErrors[definition.name]}
            onChange={onChange}
        />
    );
};
