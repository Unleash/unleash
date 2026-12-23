import type { ISegment } from '../../types/model.js';
import type { ResourceLimitsService } from '../resource-limits/resource-limits-service.js';

export type SegmentCountResult =
    | { status: 'valid' }
    | { status: 'too-many-segments'; limit: number };

export type SegmentAccessResult =
    | { status: 'valid' }
    | { status: 'missing-segments'; segmentIds: number[] }
    | { status: 'segments-of-other-projects'; segments: ISegment[] };

export class SegmentAccessValidator {
    private resourceLimitsService: ResourceLimitsService;

    constructor(resourceLimitsService: ResourceLimitsService) {
        this.resourceLimitsService = resourceLimitsService;
    }

    async validateCount(segmentCount: number): Promise<SegmentCountResult> {
        const { strategySegments: limit } =
            await this.resourceLimitsService.getResourceLimits();
        if (segmentCount > limit) {
            return { status: 'too-many-segments', limit };
        }
        return { status: 'valid' };
    }

    validateAccess({
        projectId,
        segmentIds,
        segments,
    }: {
        projectId: string;
        segmentIds: number[];
        segments: ISegment[];
    }): SegmentAccessResult {
        const foundIds = segments.map((segment) => segment.id);
        const uniqueSegmentIds = [...new Set(segmentIds)];
        const missingIds = uniqueSegmentIds.filter(
            (id) => !foundIds.includes(id),
        );
        if (missingIds.length > 0) {
            return { status: 'missing-segments', segmentIds: missingIds };
        }
        const segmentsOfOtherProjects = segments.filter(
            (segment) => segment.project && segment.project !== projectId,
        );
        if (segmentsOfOtherProjects.length > 0) {
            return {
                status: 'segments-of-other-projects',
                segments: segmentsOfOtherProjects,
            };
        }
        return { status: 'valid' };
    }
}
