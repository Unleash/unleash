import type {
    IClientSegment,
    IFeatureStrategySegment,
    ISegment,
} from '../../types/index.js';
import type { ISegmentReadModel } from './segment-read-model-type.js';

export class FakeSegmentReadModel implements ISegmentReadModel {
    constructor(public segments: ISegment[] = []) {}
    async getAll(ids: number[] = []): Promise<ISegment[]> {
        if (ids.length === 0) {
            return this.segments;
        }
        return this.segments.filter((segment) => ids.includes(segment.id));
    }

    async getAllFeatureStrategySegments(): Promise<IFeatureStrategySegment[]> {
        return [];
    }

    async getActive(): Promise<ISegment[]> {
        return this.segments;
    }

    async getActiveForClient(): Promise<IClientSegment[]> {
        return [];
    }

    async getAllForClientIds(ids: number[] = []): Promise<IClientSegment[]> {
        const segments = this.segments.filter((segment) =>
            ids.includes(segment.id),
        );
        return segments.map(({ id, name, constraints }) => ({
            id,
            name,
            constraints,
        }));
    }
}
