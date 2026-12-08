import { createTestConfig } from '../../../test/config/test-config.js';
import { TEST_AUDIT_USER } from '../../types/index.js';
import { collectIds } from '../../util/collect-ids.js';
import { DEFAULT_STRATEGY_SEGMENTS_LIMIT } from '../../util/segments.js';
import { createFakeSegmentService } from './createSegmentService.js';

test('adds segments in id order so opposite-order requests do not deadlock', async () => {
    const segmentService = createFakeSegmentService(createTestConfig());
    const createSegment = (name: string) =>
        segmentService.create({ name, constraints: [] }, TEST_AUDIT_USER);
    const first = await createSegment('first');
    const second = await createSegment('second');
    const third = await createSegment('third');

    await segmentService.updateStrategySegments('strategy', [
        third.id,
        first.id,
        second.id,
    ]);

    const segments = await segmentService.getByStrategy('strategy');
    expect(collectIds(segments)).toEqual([first.id, second.id, third.id]);
});

test('refuses more segments than a strategy allows before looking any up', async () => {
    const segmentService = createFakeSegmentService(createTestConfig());
    const missingSegmentIds = Array.from(
        { length: DEFAULT_STRATEGY_SEGMENTS_LIMIT + 1 },
        (_, index) => index + 1,
    );

    await expect(
        segmentService.validateProjectCanAccessSegments(
            'default',
            missingSegmentIds,
        ),
    ).rejects.toThrow(
        `Strategies may not have more than ${DEFAULT_STRATEGY_SEGMENTS_LIMIT} segments`,
    );
});
