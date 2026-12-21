import { TableCell, TableRow } from '@mui/material';
import { CopyButton } from 'component/common/CopyButton/CopyButton';

type ApiUrlTableRowProps = {
    title: string;
    url: string;
};

export const ApiUrlTableRow: React.FC<ApiUrlTableRowProps> = ({
    title,
    url,
}) => {
    return (
        <TableRow>
            <TableCell component='th' scope='row'>
                {title}
            </TableCell>
            <TableCell>
                <pre style={{ display: 'inline' }}>{url}</pre>
            </TableCell>
            <TableCell align='center'>
                <CopyButton value={url} title={`Copy ${title} URL`} />
            </TableCell>
        </TableRow>
    );
};
