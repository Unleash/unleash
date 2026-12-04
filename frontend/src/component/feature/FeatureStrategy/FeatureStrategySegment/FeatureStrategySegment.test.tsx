import { useState } from 'react';
import { expect, test } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import type { ISegment } from 'interfaces/segment';
import { FeatureStrategySegment } from './FeatureStrategySegment.tsx';

const server = testServerSetup();

const segment = (id: number): ISegment => ({
    id,
    name: `segment-${id}`,
    description: '',
    createdAt: '2023-01-01T00:00:00Z',
    createdBy: 'test-user',
    constraints: [],
});

const availableSegments = [1, 2, 3].map(segment);

const SegmentPicker = ({
    initialSegments = [],
}: {
    initialSegments?: ISegment[];
}) => {
    const [segments, setSegments] = useState<ISegment[]>(initialSegments);
    return (
        <FeatureStrategySegment segments={segments} setSegments={setSegments} />
    );
};

test('shows the empty state only once an empty segment list has loaded', async () => {
    testServerRoute(server, '/api/admin/segments', { segments: [] });
    render(<SegmentPicker />, {
        permissions: [{ permission: 'CREATE_SEGMENT' }],
    });

    expect(screen.getByRole('button', { name: 'Add segment' })).toBeDisabled();
    expect(
        screen.queryByText(/No segments configured/),
    ).not.toBeInTheDocument();

    expect(
        await screen.findByText(
            'No segments configured. Save an audience once and reuse it across flags.',
        ),
    ).toBeInTheDocument();
    expect(
        screen.queryByRole('button', { name: 'Add segment' }),
    ).not.toBeInTheDocument();
    expect(
        screen.getByRole('link', { name: 'Create segment' }),
    ).toBeInTheDocument();
});

test('reaching the strategy segment limit warns and blocks further segments', async () => {
    testServerRoute(server, '/api/admin/segments', {
        segments: availableSegments,
    });
    testServerRoute(server, '/api/admin/ui-config', {
        resourceLimits: { strategySegments: 1 },
    });
    render(<SegmentPicker />);
    await userEvent.click(
        await screen.findByRole('button', { name: 'Add segment' }),
    );
    const limitWarning = 'Max 1 segments per strategy.';

    expect(screen.queryByText(limitWarning)).not.toBeInTheDocument();

    await userEvent.click(
        await screen.findByRole('option', { name: /segment-1/ }),
    );
    expect(await screen.findByText(limitWarning)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('option', { name: /segment-2/ }));
    expect(screen.getByRole('option', { name: /segment-2/ })).toHaveAttribute(
        'aria-selected',
        'false',
    );

    await userEvent.click(screen.getByRole('option', { name: /segment-1/ }));
    expect(screen.queryByText(limitWarning)).not.toBeInTheDocument();
});

test('deleting a segment chip with the keyboard keeps focus on a neighbouring chip, and on the add segment button when none are left', async () => {
    testServerRoute(server, '/api/admin/segments', {
        segments: availableSegments,
    });
    render(<SegmentPicker initialSegments={availableSegments} />);

    screen.getByRole('button', { name: 'segment-3' }).focus();
    await userEvent.keyboard('{Backspace}');
    expect(screen.getByRole('button', { name: 'segment-2' })).toHaveFocus();

    screen.getByRole('button', { name: 'segment-1' }).focus();
    await userEvent.keyboard('{Backspace}');
    expect(screen.getByRole('button', { name: 'segment-2' })).toHaveFocus();

    await userEvent.keyboard('{Backspace}');
    expect(screen.getByRole('button', { name: 'Add segment' })).toHaveFocus();
});
