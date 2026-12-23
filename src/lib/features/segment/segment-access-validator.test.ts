import { createTestConfig } from '../../../test/config/test-config.js';
import { ResourceLimitsService } from '../resource-limits/resource-limits-service.js';
import { SegmentAccessValidator } from './segment-access-validator.js';

const segment = ({ id, project }: { id: number; project?: string }) => ({
    id,
    project,
    name: `segment-${id}`,
    constraints: [],
    createdAt: new Date(),
});

const createValidator = () => {
    const resourceLimitsService = new ResourceLimitsService(createTestConfig());
    const validator = new SegmentAccessValidator(resourceLimitsService);
    return { validator, resourceLimitsService };
};

test('reports more segments than the limit', async () => {
    const { validator, resourceLimitsService } = createValidator();
    const { strategySegments: limit } =
        await resourceLimitsService.getResourceLimits();

    const atLimit = await validator.validateCount(limit);
    const overLimit = await validator.validateCount(limit + 1);

    expect(atLimit).toEqual({ status: 'valid' });
    expect(overLimit).toEqual({ status: 'too-many-segments', limit });
});

test('reports the segments that were not found', () => {
    const { validator } = createValidator();
    const foundSegment = segment({ id: 7 });
    const missingSegmentId = 8;

    const result = validator.validateAccess({
        projectId: 'default',
        segmentIds: [foundSegment.id, missingSegmentId],
        segments: [foundSegment],
    });

    expect(result).toEqual({
        status: 'missing-segments',
        segmentIds: [missingSegmentId],
    });
});

test('reports the segments that belong to another project', () => {
    const { validator } = createValidator();
    const ownSegment = segment({ id: 7, project: 'default' });
    const otherProjectSegment = segment({ id: 8, project: 'other' });

    const result = validator.validateAccess({
        projectId: 'default',
        segmentIds: [ownSegment.id, otherProjectSegment.id],
        segments: [ownSegment, otherProjectSegment],
    });

    expect(result).toEqual({
        status: 'segments-of-other-projects',
        segments: [otherProjectSegment],
    });
});

test('accepts segments of the project and segments without a project', () => {
    const { validator } = createValidator();
    const ownSegment = segment({ id: 7, project: 'default' });
    const globalSegment = segment({ id: 8 });

    const result = validator.validateAccess({
        projectId: 'default',
        segmentIds: [ownSegment.id, globalSegment.id],
        segments: [ownSegment, globalSegment],
    });

    expect(result).toEqual({ status: 'valid' });
});
