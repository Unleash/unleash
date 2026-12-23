import type { IUnleashConfig } from '../../types/option.js';
import {
    type IAuditUser,
    type IFlagResolver,
    type IUnleashStores,
    SegmentCreatedEvent,
    SegmentDeletedEvent,
    SegmentUpdatedEvent,
    SKIP_CHANGE_REQUEST,
    UPDATE_PROJECT_SEGMENT,
    UPDATE_SEGMENT,
} from '../../types/index.js';
import NameExistsError from '../../error/name-exists-error.js';
import type { ISegmentStore } from './segment-store-type.js';
import type { ISegment } from '../../types/model.js';
import { segmentSchema } from '../../services/segment-schema.js';
import type User from '../../types/user.js';
import type { IFeatureStrategiesStore } from '../feature-toggle/types/feature-toggle-strategies-store-type.js';
import BadDataError from '../../error/bad-data-error.js';
import type {
    ISegmentService,
    StrategiesUsingSegment,
} from './segment-service-interface.js';
import {
    ConflictError,
    InvalidOperationError,
    NotFoundError,
    PermissionError,
} from '../../error/index.js';
import type { IChangeRequestAccessReadModel } from '../change-request-access-service/change-request-access-read-model.js';
import type { IPrivateProjectChecker } from '../private-project/privateProjectCheckerType.js';
import type EventService from '../events/event-service.js';
import type { IChangeRequestSegmentUsageReadModel } from '../change-request-segment-usage-service/change-request-segment-usage-read-model.js';
import type { IReleasePlanTemplateSegmentUsageReadModel } from '../release-plans/release-plan-template-segment-usage-read-model-type.js';
import type { UpsertSegmentSchema } from '../../openapi/index.js';
import { throwExceedsLimitError } from '../../error/exceeds-limit-error.js';
import type { ResourceLimitsService } from '../resource-limits/resource-limits-service.js';
import type { IConstraintValidator } from '../constraints/constraint-validator-type.js';
import type { AccessService } from '../../services/access-service.js';
import type { SegmentAccessValidator } from './segment-access-validator.js';

export class SegmentService implements ISegmentService {
    private segmentStore: ISegmentStore;

    private featureStrategiesStore: IFeatureStrategiesStore;

    private changeRequestAccessReadModel: IChangeRequestAccessReadModel;

    private changeRequestSegmentUsageReadModel: IChangeRequestSegmentUsageReadModel;

    private releasePlanTemplateSegmentUsageReadModel: IReleasePlanTemplateSegmentUsageReadModel;

    private config: IUnleashConfig;

    private flagResolver: IFlagResolver;

    private eventService: EventService;

    private privateProjectChecker: IPrivateProjectChecker;

    private resourceLimitsService: ResourceLimitsService;

    private constraintValidator: IConstraintValidator;

    private accessService: Pick<AccessService, 'hasPermission'>;

    private segmentAccessValidator: SegmentAccessValidator;

    constructor(
        {
            segmentStore,
            featureStrategiesStore,
        }: Pick<IUnleashStores, 'segmentStore' | 'featureStrategiesStore'>,
        changeRequestAccessReadModel: IChangeRequestAccessReadModel,
        changeRequestSegmentUsageReadModel: IChangeRequestSegmentUsageReadModel,
        releasePlanTemplateSegmentUsageReadModel: IReleasePlanTemplateSegmentUsageReadModel,
        config: IUnleashConfig,
        eventService: EventService,
        privateProjectChecker: IPrivateProjectChecker,
        resourceLimitsService: ResourceLimitsService,
        constraintValidator: IConstraintValidator,
        accessService: Pick<AccessService, 'hasPermission'>,
        segmentAccessValidator: SegmentAccessValidator,
    ) {
        this.segmentStore = segmentStore;
        this.featureStrategiesStore = featureStrategiesStore;
        this.eventService = eventService;
        this.changeRequestAccessReadModel = changeRequestAccessReadModel;
        this.changeRequestSegmentUsageReadModel =
            changeRequestSegmentUsageReadModel;
        this.releasePlanTemplateSegmentUsageReadModel =
            releasePlanTemplateSegmentUsageReadModel;
        this.privateProjectChecker = privateProjectChecker;
        this.flagResolver = config.flagResolver;
        this.resourceLimitsService = resourceLimitsService;
        this.constraintValidator = constraintValidator;
        this.accessService = accessService;
        this.segmentAccessValidator = segmentAccessValidator;
        this.config = config;
    }

    async get(id: number, userId?: number): Promise<ISegment> {
        const segment = await this.segmentStore.get(id);
        if (segment === undefined) {
            throw new NotFoundError(`Could not find segment with id ${id}`);
        }

        await this.verifySegmentAccess(segment, id, userId);

        return segment;
    }

    async getAll(userId?: number): Promise<ISegment[]> {
        const segments = await this.segmentStore.getAll(
            this.config.isEnterprise,
        );

        if (!userId) {
            return segments;
        }

        const accessibleProjects =
            await this.privateProjectChecker.getUserAccessibleProjects(userId);

        if (accessibleProjects.mode === 'all') {
            return segments;
        }

        return segments.filter((segment) => {
            if (!segment.project) {
                return true;
            }
            return accessibleProjects.projects.includes(segment.project);
        });
    }

    async getByStrategy(strategyId: string): Promise<ISegment[]> {
        return this.segmentStore.getByStrategy(strategyId);
    }

    async getVisibleStrategies(
        id: number,
        userId: number,
    ): Promise<StrategiesUsingSegment> {
        const segment = await this.segmentStore.get(id);
        if (segment === undefined) {
            throw new NotFoundError(`Could not find segment with id ${id}`);
        }

        await this.verifySegmentAccess(segment, id, userId);

        const allStrategies = await this.getAllStrategies(id);
        const accessibleProjects =
            await this.privateProjectChecker.getUserAccessibleProjects(userId);
        if (accessibleProjects.mode === 'all') {
            return allStrategies;
        } else {
            const filter = (strategy) =>
                accessibleProjects.projects.includes(strategy.projectId);
            return {
                strategies: allStrategies.strategies.filter(filter),
                changeRequestStrategies:
                    allStrategies.changeRequestStrategies.filter(filter),
            };
        }
    }

    private async verifySegmentAccess(
        segment: ISegment,
        id: number,
        userId?: number,
    ): Promise<void> {
        if (segment.project && userId) {
            const hasAccess =
                await this.privateProjectChecker.hasAccessToProject(
                    userId,
                    segment.project,
                );
            if (!hasAccess) {
                throw new NotFoundError(`Could not find segment with id ${id}`);
            }
        }
    }

    async getAllStrategies(id: number): Promise<StrategiesUsingSegment> {
        const strategies =
            await this.featureStrategiesStore.getStrategiesBySegment(id);

        if (this.config.isEnterprise) {
            const changeRequestStrategies =
                await this.changeRequestSegmentUsageReadModel.getStrategiesUsedInActiveChangeRequests(
                    id,
                );

            return { strategies, changeRequestStrategies };
        }

        return { strategies, changeRequestStrategies: [] };
    }

    async isInUse(id: number): Promise<boolean> {
        const { strategies, changeRequestStrategies } =
            await this.getAllStrategies(id);

        return strategies.length > 0 || changeRequestStrategies.length > 0;
    }

    async validateSegmentLimit() {
        const { segments: limit } =
            await this.resourceLimitsService.getResourceLimits();

        const segmentCount = await this.segmentStore.count();

        if (segmentCount >= limit) {
            throwExceedsLimitError(this.config.eventBus, {
                resource: 'segment',
                limit,
            });
        }
    }

    async create(data: unknown, auditUser: IAuditUser): Promise<ISegment> {
        await this.validateSegmentLimit();

        const input = await segmentSchema.validateAsync(data);
        await this.constraintValidator.validateConstraints(input.constraints);
        this.validateSegmentValuesLimit(input);
        await this.validateName(input.name);
        const segment = await this.segmentStore.create(input, auditUser);

        await this.eventService.storeEvent(
            new SegmentCreatedEvent({
                data: segment,
                project: segment.project,
                auditUser,
            }),
        );

        return segment;
    }

    async update(
        id: number,
        data: UpsertSegmentSchema,
        user: User,
        auditUser: IAuditUser,
    ): Promise<void> {
        const segment = await this.get(id);
        await this.stopWhenChangeRequestsEnabled(segment.project, user);

        const input = await segmentSchema.validateAsync(data);
        const project = input.project || undefined;
        if (project !== segment.project) {
            await this.stopWhenNotAllowedToMoveTo(project, user);
            await this.stopWhenChangeRequestsEnabled(project, user);
        }
        return this.unprotectedUpdate(id, data, auditUser);
    }

    async unprotectedUpdate(
        id: number,
        data: UpsertSegmentSchema,
        auditUser: IAuditUser,
    ): Promise<void> {
        const input = await segmentSchema.validateAsync(data);
        await this.constraintValidator.validateConstraints(input.constraints);
        this.validateSegmentValuesLimit(input);
        const preData = await this.segmentStore.get(id);
        if (preData === undefined) {
            throw new NotFoundError(
                `Could not find segment with id ${id} to update`,
            );
        }
        if (preData.name !== input.name) {
            await this.validateName(input.name);
        }

        await this.validateSegmentProject(id, input);

        const segment = await this.segmentStore.update(id, input);

        await this.eventService.storeEvent(
            new SegmentUpdatedEvent({
                data: segment,
                preData,
                project: segment.project!,
                auditUser,
            }),
        );
    }

    async delete(id: number, user: User, auditUser: IAuditUser): Promise<void> {
        const segment = await this.segmentStore.get(id);
        if (segment === undefined) {
            /// Already deleted
            return;
        }
        await this.stopWhenChangeRequestsEnabled(segment.project, user);
        await this.stopWhenUsedByReleaseTemplate(id, segment.name);
        await this.segmentStore.delete(id);
        await this.eventService.storeEvent(
            new SegmentDeletedEvent({
                preData: segment,
                project: segment.project,
                auditUser,
            }),
        );
    }

    async unprotectedDelete(id: number, auditUser: IAuditUser): Promise<void> {
        const segment = await this.segmentStore.get(id);
        // pending change requests don't count: one that uses the segment fails at its own apply
        const strategies =
            await this.featureStrategiesStore.getStrategiesBySegment(id);
        if (strategies.length > 0) {
            throw new ConflictError(
                `Segment "${segment?.name}" is in use. To delete it, first remove it from all flags.`,
            );
        }
        await this.stopWhenUsedByReleaseTemplate(id, segment?.name);
        await this.segmentStore.delete(id);
        await this.eventService.storeEvent(
            new SegmentDeletedEvent({
                preData: segment,
                auditUser,
            }),
        );
    }

    async cloneStrategySegments(
        sourceStrategyId: string,
        targetStrategyId: string,
    ): Promise<void> {
        const sourceStrategySegments =
            await this.getByStrategy(sourceStrategyId);
        await Promise.all(
            sourceStrategySegments.map((sourceStrategySegment) => {
                return this.addToStrategy(
                    sourceStrategySegment.id,
                    targetStrategyId,
                );
            }),
        );
    }

    // Used by unleash-enterprise.
    async addToStrategy(id: number, strategyId: string): Promise<void> {
        const segments = await this.getByStrategy(strategyId);
        await this.validateStrategySegmentCount(segments.length + 1);
        await this.segmentStore.addToStrategy(id, strategyId);
    }

    async updateStrategySegments(
        strategyId: string,
        segmentIds: number[],
    ): Promise<void> {
        await this.validateStrategySegmentCount(segmentIds.length);

        const segments = await this.getByStrategy(strategyId);
        const currentSegmentIds = segments.map((segment) => segment.id);

        const segmentIdsToRemove = currentSegmentIds.filter(
            (id) => !segmentIds.includes(id),
        );

        await Promise.all(
            segmentIdsToRemove.map((segmentId) =>
                this.removeFromStrategy(segmentId, strategyId),
            ),
        );

        const segmentIdsToAdd = segmentIds
            .filter((id) => !currentSegmentIds.includes(id))
            .sort((a, b) => a - b);

        await Promise.all(
            segmentIdsToAdd.map((segmentId) =>
                this.addToStrategy(segmentId, strategyId),
            ),
        );
    }

    async validateProjectCanAccessSegments(
        projectId: string,
        segmentIds?: number[],
    ): Promise<void> {
        if (segmentIds && segmentIds.length > 0) {
            await this.validateStrategySegmentCount(segmentIds.length);
            const segments = await Promise.all(
                segmentIds.map((segmentId) => this.get(segmentId)),
            );
            const result = this.segmentAccessValidator.validateAccess({
                projectId,
                segmentIds,
                segments,
            });
            if (result.status === 'missing-segments') {
                const [firstMissingId] = result.segmentIds;
                throw new NotFoundError(
                    `No segment exists with ID "${firstMissingId}"`,
                );
            }
            if (result.status === 'segments-of-other-projects') {
                throw new BadDataError(
                    `The segments ${result.segments.map((s) => `${s.name} with id ${s.id}`).join(',')} does not belong to project "${projectId}"`,
                );
            }
        }
    }

    async validateStrategyBelongsToProjectAndEnvironment({
        strategyId,
        projectId,
        environment,
    }: {
        strategyId: string;
        projectId: string;
        environment: string;
    }): Promise<void> {
        const strategy = await this.featureStrategiesStore.get(strategyId);
        if (
            strategy?.projectId !== projectId ||
            strategy.environment !== environment
        ) {
            throw new InvalidOperationError(
                `Strategy ${strategyId} does not belong to project ${projectId} and environment ${environment}`,
            );
        }
    }

    // Used by unleash-enterprise.
    async removeFromStrategy(id: number, strategyId: string): Promise<void> {
        await this.segmentStore.removeFromStrategy(id, strategyId);
    }

    async validateName(name: string): Promise<void> {
        if (!name) {
            throw new BadDataError('Segment name cannot be empty');
        }

        if (await this.segmentStore.existsByName(name)) {
            throw new NameExistsError('Segment name already exists');
        }
    }

    private async validateStrategySegmentCount(count: number): Promise<void> {
        const result = await this.segmentAccessValidator.validateCount(count);
        if (result.status === 'too-many-segments') {
            throw new BadDataError(
                `Strategies may not have more than ${result.limit} segments`,
            );
        }
    }

    private validateSegmentValuesLimit(segment: Omit<ISegment, 'id'>): void {
        const { segmentValuesLimit } = this.config;

        const valuesCount = segment.constraints
            .flatMap((constraint) => constraint.values?.length ?? 0)
            .reduce((acc, length) => acc + length, 0);

        if (valuesCount > segmentValuesLimit) {
            throw new BadDataError(
                `Segments may not have more than ${segmentValuesLimit} values`,
            );
        }
    }

    private async validateSegmentProject(
        id: number,
        segment: Omit<ISegment, 'id'>,
    ): Promise<void> {
        const { strategies, changeRequestStrategies } =
            await this.getAllStrategies(id);

        const projectsUsed = new Set(
            [strategies, changeRequestStrategies].flatMap((strats) =>
                strats.map((strategy) => strategy.projectId),
            ),
        );

        if (
            segment.project &&
            (projectsUsed.size > 1 ||
                (projectsUsed.size === 1 && !projectsUsed.has(segment.project)))
        ) {
            throw new BadDataError(
                `Invalid project. Segment is being used by strategies in other projects: ${Array.from(
                    projectsUsed,
                ).join(', ')}`,
            );
        }
    }

    private async stopWhenNotAllowedToMoveTo(
        project: string | undefined,
        user: User,
    ) {
        const permissions = project
            ? [UPDATE_SEGMENT, UPDATE_PROJECT_SEGMENT]
            : [UPDATE_SEGMENT];
        const allowed = await this.accessService.hasPermission(
            user,
            permissions,
            project,
        );
        if (!allowed) {
            throw new PermissionError(permissions);
        }
    }

    private async stopWhenChangeRequestsEnabled(project?: string, user?: User) {
        if (!project) return;
        const canBypass =
            await this.changeRequestAccessReadModel.canBypassChangeRequestForProject(
                project,
                user,
            );
        if (!canBypass) {
            throw new PermissionError(SKIP_CHANGE_REQUEST);
        }
    }

    private async stopWhenUsedByReleaseTemplate(id: number, name?: string) {
        if (
            await this.releasePlanTemplateSegmentUsageReadModel.isSegmentUsedInActiveTemplates(
                id,
            )
        ) {
            throw new ConflictError(
                `Segment "${name}" is in use. To delete it, first remove it from all release templates or archive them.`,
            );
        }
    }
}
