import type { HTMLAttributes, Key } from 'react';
import type { IAutocompleteBoxOption } from '../../../common/AutocompleteBox/AutocompleteBox.tsx';
import type {
    AutocompleteRenderInputParams,
    AutocompleteRenderOptionState,
} from '@mui/material/Autocomplete';
import { styled } from '@mui/system';
import {
    capitalize,
    Checkbox,
    Paper,
    TextField,
    Autocomplete,
    autocompleteClasses,
} from '@mui/material';
import CheckBoxOutlineBlankIcon from '@mui/icons-material/CheckBoxOutlineBlank';
import CheckBoxIcon from '@mui/icons-material/CheckBox';
import { FormField } from 'component/common/FormField/FormField';

export interface IIntegrationMultiSelectorProps {
    options: IAutocompleteBoxOption[];
    selectedItems: string[];
    onChange: (value: string[]) => void;
    error?: string;
    onFocus?: () => void;
    entityName: string;
    description: string;
    note?: string;
    required?: boolean;
    allLabel?: string;
}

const StyledCheckbox = styled(Checkbox)(() => ({
    marginRight: '0.2em',
}));

const ALL_VALUE = '';

const CHOSEN_PLACEHOLDER_SX = {
    [`& .${autocompleteClasses.input}::placeholder`]: {
        color: 'text.primary',
        opacity: 1,
    },
};

const CustomPaper = ({ ...props }) => <Paper elevation={8} {...props} />;

export const IntegrationMultiSelector = ({
    options,
    selectedItems,
    onChange,
    error,
    onFocus,
    entityName,
    description,
    note,
    required,
    allLabel,
}: IIntegrationMultiSelectorProps) => {
    const hasSelection = selectedItems.length > 0;
    const filterPlaceholder = `Select ${entityName}s to filter by`;
    const allPlaceholder = hasSelection ? undefined : allLabel;
    const selectableOptions = allLabel
        ? [{ value: ALL_VALUE, label: allLabel }, ...options]
        : options;
    const isChecked = (option: IAutocompleteBoxOption, selected: boolean) =>
        option.value === ALL_VALUE ? !hasSelection : selected;
    const fieldLabel = (
        <>
            {capitalize(`${entityName}s`)}
            {required ? '*' : ''}
        </>
    );

    const renderInput = (params: AutocompleteRenderInputParams) => (
        <TextField
            {...params}
            error={Boolean(error)}
            helperText={error || note}
            variant='outlined'
            placeholder={allLabel ? allPlaceholder : filterPlaceholder}
            onFocus={onFocus}
            data-testid={`select-${entityName}-input`}
        />
    );

    const renderOption = (
        props: HTMLAttributes<HTMLLIElement> & { key?: Key },
        option: IAutocompleteBoxOption,
        { selected }: AutocompleteRenderOptionState,
    ) => {
        const { key, ...rest } = props;
        const checked = isChecked(option, selected);
        const optionProps = { ...rest, 'aria-selected': checked };
        return (
            <li key={key} {...optionProps}>
                <StyledCheckbox
                    icon={<CheckBoxOutlineBlankIcon fontSize='small' />}
                    checkedIcon={<CheckBoxIcon fontSize='small' />}
                    checked={checked}
                />
                {option.label}
            </li>
        );
    };

    const control = (
        <Autocomplete
            size='large'
            multiple
            limitTags={2}
            options={selectableOptions}
            disableCloseOnSelect
            getOptionLabel={({ label }) => label}
            fullWidth
            renderOption={renderOption}
            renderInput={renderInput}
            value={options.filter((option) =>
                selectedItems.includes(option.value),
            )}
            onChange={(_, input) => {
                const state = input.map(({ value }) => value);
                onChange(state.includes(ALL_VALUE) ? [] : state);
            }}
            slots={{
                paper: CustomPaper,
            }}
            sx={allLabel ? CHOSEN_PLACEHOLDER_SX : undefined}
        />
    );

    return (
        <FormField label={fieldLabel} description={description}>
            {control}
        </FormField>
    );
};
