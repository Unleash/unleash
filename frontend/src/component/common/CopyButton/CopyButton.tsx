import { IconButton, Tooltip } from '@mui/material';
import CopyIcon from '@mui/icons-material/FileCopy';
import copy from 'copy-to-clipboard';
import useToast from 'hooks/useToast';

interface ICopyButtonProps {
    value: string;
    title: string;
}

export const CopyButton = ({ value, title }: ICopyButtonProps) => {
    const { setToastData } = useToast();

    const copyValue = () => {
        if (copy(value)) {
            setToastData({ type: 'success', text: 'Copied to clipboard' });
        } else {
            setToastData({
                type: 'error',
                text: 'Could not copy to clipboard',
            });
        }
    };

    return (
        <Tooltip title={title} arrow>
            <IconButton onClick={copyValue} size='small'>
                <CopyIcon />
            </IconButton>
        </Tooltip>
    );
};
