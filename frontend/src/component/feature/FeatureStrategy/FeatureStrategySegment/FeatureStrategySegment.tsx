import type React from 'react';
import { useId, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { ISegment } from 'interfaces/segment';
import { SelectPopover } from 'component/common/SelectPopover/SelectPopover.tsx';
import { FeatureStrategySegmentList } from 'component/feature/FeatureStrategy/FeatureStrategySegment/FeatureStrategySegmentList';
import { SegmentDocsStrategyWarning } from 'component/segments/SegmentDocs';
import { useSegmentLimits } from 'hooks/api/getters/useSegmentLimits/useSegmentLimits';
import { useAssignableSegments } from 'hooks/api/getters/useSegments/useAssignableSegments.ts';
import { Box, Button, styled, Typography, useTheme } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import OpenInNew from '@mui/icons-material/OpenInNew';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import { HelpIcon } from 'component/common/HelpIcon/HelpIcon';
import { useCreateSegmentLink } from 'component/segments/hooks/useCreateSegmentLink';

const pluralize = (count: number, noun: string) =>
    `${count} ${noun}${count === 1 ? '' : 's'}`;

interface IFeatureStrategySegmentProps {
    segments: ISegment[];
    setSegments: React.Dispatch<React.SetStateAction<ISegment[]>>;
}

const StyledBox = styled(Box)(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(1),
}));

const StyledRow = styled(Box)({
    display: 'flex',
    justifyContent: 'space-between',
});

const StyledTitle = styled('h3')(({ theme }) => ({
    margin: 0,
    fontSize: 'inherit',
    fontWeight: theme.typography.fontWeightMedium,
    color: theme.palette.text.secondary,
}));

const StyledHelpIconBox = styled(Box)({
    display: 'flex',
    alignItems: 'center',
});

const StyledLimitWarning = styled('div')(({ theme }) => ({
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1.5),
    padding: theme.spacing(1, 2),
    borderTop: `1px solid ${theme.palette.warning.containerBorder}`,
    backgroundColor: theme.palette.warning.container,
    color: theme.palette.warning.onContainer,
    fontSize: theme.typography.body2.fontSize,
}));

const StyledLimitWarningIcon = styled(WarningAmberIcon)(({ theme }) => ({
    color: theme.palette.warning.main,
}));

const StyledEmptyState = styled('p')(({ theme }) => ({
    margin: 0,
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(2),
    fontSize: theme.typography.caption.fontSize,
    color: theme.palette.text.secondary,
}));

const NoSegmentsConfigured = () => {
    const createSegmentLink = useCreateSegmentLink();

    return (
        <StyledEmptyState>
            No segments configured. Save an audience once and reuse it across
            flags.
            {createSegmentLink.canCreate ? (
                <Button
                    component={Link}
                    to={createSegmentLink.path}
                    target='_blank'
                    rel='noopener'
                    variant='text'
                    size='medium'
                    endIcon={<OpenInNew />}
                >
                    Create segment
                </Button>
            ) : null}
        </StyledEmptyState>
    );
};

export const FeatureStrategySegment = ({
    segments: selectedSegments,
    setSegments: setSelectedSegments,
}: IFeatureStrategySegmentProps) => {
    const theme = useTheme();
    const titleId = useId();
    const {
        segments: availableSegments = [],
        loading: availableSegmentsLoading,
    } = useAssignableSegments();
    const addSegmentButtonRef = useRef<HTMLButtonElement>(null);
    const [addSegmentAnchor, setAddSegmentAnchor] =
        useState<HTMLButtonElement | null>(null);
    const { strategySegmentsLimit } = useSegmentLimits();

    const atStrategySegmentsLimit: boolean = Boolean(
        strategySegmentsLimit &&
            selectedSegments.length >= strategySegmentsLimit,
    );

    const availableSegmentsById = useMemo(
        () =>
            new Map(
                availableSegments.map((segment) => [
                    String(segment.id),
                    segment,
                ]),
            ),
        [availableSegments],
    );

    const selectedSegmentIds = new Set(
        selectedSegments.map((segment) => segment.id),
    );

    const segmentOptions = availableSegments.map((segment) => ({
        value: String(segment.id),
        label: segment.name,
        detail: pluralize(segment.constraints?.length ?? 0, 'rule'),
        disabled:
            atStrategySegmentsLimit && !selectedSegmentIds.has(segment.id),
    }));

    const onSegmentsChange = (keys: string[]) => {
        const newSegments = keys
            .map((key) => availableSegmentsById.get(key))
            .filter((segment): segment is ISegment => Boolean(segment));
        setSelectedSegments(newSegments);
    };

    const noSegmentsConfigured =
        !availableSegmentsLoading &&
        availableSegments.length === 0 &&
        selectedSegments.length === 0;

    return (
        <StyledBox role='group' aria-labelledby={titleId}>
            <StyledRow>
                <StyledHelpIconBox>
                    <StyledTitle id={titleId}>Segments</StyledTitle>
                    <HelpIcon
                        htmlTooltip
                        size={theme.fontSizes.smallBody}
                        tooltip={
                            <Box>
                                <Typography variant='body2'>
                                    Segments are reusable sets of constraints
                                    that can be defined once and reused across
                                    feature toggle configurations. You can
                                    create a segment on the global or the
                                    project level. Read more about segments{' '}
                                    <a
                                        href='https://docs.getunleash.io/concepts/segments'
                                        target='_blank'
                                        rel='noopener noreferrer'
                                    >
                                        here
                                    </a>
                                </Typography>
                            </Box>
                        }
                    />
                </StyledHelpIconBox>
                {noSegmentsConfigured ? (
                    <NoSegmentsConfigured />
                ) : (
                    <Button
                        ref={addSegmentButtonRef}
                        variant='outlined'
                        size='medium'
                        startIcon={<AddIcon />}
                        disabled={
                            availableSegmentsLoading || atStrategySegmentsLimit
                        }
                        onClick={() =>
                            setAddSegmentAnchor(addSegmentButtonRef.current)
                        }
                    >
                        Add segment
                    </Button>
                )}
                <SelectPopover
                    open={Boolean(addSegmentAnchor)}
                    anchorEl={addSegmentAnchor}
                    onClose={() => setAddSegmentAnchor(null)}
                    options={segmentOptions}
                    multiple
                    selected={selectedSegments.map((segment) =>
                        String(segment.id),
                    )}
                    onChange={onSegmentsChange}
                    searchPlaceholderText='Search segments'
                    horizontalAlign='right'
                    renderBelowOptions={() =>
                        atStrategySegmentsLimit ? (
                            <StyledLimitWarning role='alert'>
                                <StyledLimitWarningIcon />
                                Max {strategySegmentsLimit} segments per
                                strategy.
                            </StyledLimitWarning>
                        ) : null
                    }
                />
            </StyledRow>
            {atStrategySegmentsLimit && <SegmentDocsStrategyWarning />}
            <FeatureStrategySegmentList
                segments={selectedSegments}
                setSegments={setSelectedSegments}
                getEmptyListFocusTarget={() => addSegmentButtonRef.current}
            />
        </StyledBox>
    );
};
