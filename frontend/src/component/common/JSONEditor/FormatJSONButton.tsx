import FormatIndentIncrease from '@mui/icons-material/FormatIndentIncrease';
import { Button, type ButtonProps, styled } from '@mui/material';
import type { FC } from 'react';
import { useJSONEditor } from './JSONEditorContext.ts';

const StyledButton = styled(Button)(({ theme }) => ({
    backgroundColor: theme.palette.background.paper,
    '&:hover': {
        backgroundColor: theme.palette.background.elevation1,
    },
}));

const formatJson = (text: string): string | undefined => {
    try {
        return JSON.stringify(JSON.parse(text), undefined, 2);
    } catch {
        return undefined;
    }
};

export const FormatJSONButton: FC<Omit<ButtonProps, 'onClick'>> = (props) => {
    const { text, readOnly, onChange } = useJSONEditor();

    if (readOnly) {
        return null;
    }

    return (
        <StyledButton
            size='medium'
            variant='outlined'
            startIcon={<FormatIndentIncrease />}
            {...props}
            onClick={() => {
                const formatted = formatJson(text);
                if (formatted !== undefined) {
                    onChange?.(formatted);
                }
            }}
        >
            Format
        </StyledButton>
    );
};
