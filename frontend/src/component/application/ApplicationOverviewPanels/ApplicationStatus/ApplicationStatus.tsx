import { Typography } from '@mui/material';
import CircleIcon from '@mui/icons-material/Circle';
import { Badge } from 'component/common/Badge/Badge';
import { TimeAgo } from 'component/common/TimeAgo/TimeAgo';
import { pluralize } from '../../pluralize.ts';
import type { IApplicationEnvironment } from '../buildApplicationEnvironments.ts';

interface IApplicationStatusProps {
    environments: Pick<IApplicationEnvironment, 'instanceCount' | 'lastSeen'>[];
}

// facts only: where instances report from, not whether the application is fine
export const ApplicationStatus = ({
    environments,
}: IApplicationStatusProps) => {
    const connected = environments.filter((e) => e.instanceCount > 0);
    if (connected.length === 0) {
        return <Badge>Not connected</Badge>;
    }
    const instanceCount = connected.reduce(
        (sum, e) => sum + e.instanceCount,
        0,
    );
    const lastSeen = connected
        .map((e) => e.lastSeen)
        .filter((seen) => seen !== null)
        .sort()
        .at(-1);

    return (
        <>
            <Badge
                color='success'
                // without sx the badge makes its icon 16px
                icon={<CircleIcon sx={{ fontSize: 8 }} />}
            >
                Connected
            </Badge>
            <Typography color='text.secondary'>
                {connected.length} of{' '}
                {pluralize(environments.length, 'environment')} ·{' '}
                {pluralize(instanceCount, 'instance')}
                {lastSeen ? (
                    <>
                        {' · last seen '}
                        <TimeAgo date={lastSeen} />
                    </>
                ) : null}
            </Typography>
        </>
    );
};
