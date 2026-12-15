import { useState } from 'react';
import { Button, styled, Typography } from '@mui/material';
import KeyboardArrowDownOutlined from '@mui/icons-material/KeyboardArrowDownOutlined';
import { prettifyLargeNumber } from 'component/common/PrettifyLargeNumber/formatLargeNumber';
import { SelectPopover } from 'component/common/SelectPopover/SelectPopover';
import type { IEnvironment } from 'interfaces/environments';
import { capitalizeFirst } from 'utils/capitalizeFirst';
import type { ApplicationEvaluationsSchema } from 'openapi';

const formatCount = prettifyLargeNumber(1000, 1);

export interface IEvaluatedEnvironment {
    name: string;
    count: number;
    type?: string;
}

const StyledTrigger = styled(Button)(({ theme }) => ({
    borderColor: theme.palette.divider,
    color: theme.palette.text.primary,
    fontWeight: theme.typography.fontWeightMedium,
}));

// the environments the application reported evaluations in, in their usual
// order, with how many
export const evaluatedEnvironments = (
    evaluations: ApplicationEvaluationsSchema['evaluations'],
    environments: IEnvironment[],
): IEvaluatedEnvironment[] => {
    const counts = new Map<string, number>();
    for (const { environment, count } of evaluations) {
        counts.set(environment, (counts.get(environment) ?? 0) + count);
    }
    const known = new Map(environments.map((e) => [e.name, e]));
    const position = (name: string) =>
        known.get(name)?.sortOrder ?? Number.MAX_SAFE_INTEGER;

    return [...counts]
        .map(([name, count]) => ({ name, count, type: known.get(name)?.type }))
        .sort(
            (a, b) =>
                position(a.name) - position(b.name) ||
                a.name.localeCompare(b.name),
        );
};

// the picked one, or else production, or else the first one
export const pickEnvironment = (
    environments: IEvaluatedEnvironment[],
    picked?: string | null,
) =>
    environments.find((e) => e.name === picked) ??
    environments.find((e) => e.type === 'production') ??
    environments[0];

const environmentLabel = (
    { name, count }: IEvaluatedEnvironment,
    noun: string,
) =>
    `${capitalizeFirst(name)} · ${formatCount(count)} ${count === 1 ? noun : `${noun}s`}`;

interface IEvaluatedEnvironmentSelectProps {
    // none when nothing was evaluated
    value?: IEvaluatedEnvironment;
    environments: IEvaluatedEnvironment[];
    onChange: (environment: string) => void;
    noun?: string;
}

export const EvaluatedEnvironmentSelect = ({
    value,
    environments,
    onChange,
    noun = 'evaluation',
}: IEvaluatedEnvironmentSelectProps) => {
    const [anchorEl, setAnchorEl] = useState<HTMLButtonElement | null>(null);

    if (!value) {
        return null;
    }
    if (environments.length === 1) {
        // nothing to switch between
        return <Typography>{environmentLabel(value, noun)}</Typography>;
    }

    return (
        <>
            <StyledTrigger
                type='button'
                variant='outlined'
                color='inherit'
                endIcon={<KeyboardArrowDownOutlined />}
                // the visible text is the picked environment, so it stays in the name
                aria-label={`Environment: ${environmentLabel(value, noun)}`}
                onClick={(event) => setAnchorEl(event.currentTarget)}
            >
                {environmentLabel(value, noun)}
            </StyledTrigger>
            <SelectPopover
                open={Boolean(anchorEl)}
                anchorEl={anchorEl}
                onClose={() => setAnchorEl(null)}
                options={environments.map((environment) => ({
                    value: environment.name,
                    label: environmentLabel(environment, noun),
                }))}
                selected={value.name}
                onChange={onChange}
                searchPlaceholderText='Search environments'
                horizontalAlign='right'
            />
        </>
    );
};
