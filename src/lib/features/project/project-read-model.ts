import type { IUnleashConfig } from '../../types/index.js';
import type { Knex } from 'knex';
import type { Db } from '../../db/db.js';
import type {
    IProjectReadModel,
    ProjectListing,
    ProjectForInsights,
    ProjectForUi,
} from './project-read-model-type.js';
import type { IProjectQuery, IProjectsQuery } from './project-store-type.js';
import metricsHelper from '../../util/metrics-helper.js';
import type { IProjectMembersCount } from './project-store.js';
import {
    parseProjectProjections,
    type ProjectProjections,
} from './project-projections.js';
type Raw<T = any> = Knex.Raw<T>;

const TABLE = 'projects';
const DB_TIME = 'db_time';

const mapProjectForUi = (
    row,
    projections: ProjectProjections,
): ProjectListing => {
    const project: ProjectListing = {
        id: row.id,
        name: row.name,
        description: row.description,
        createdAt: row.created_at,
        archivedAt: row.archived_at,
    };
    if (projections.includes('health')) {
        project.health = row.health;
        project.technicalDebt = 100 - (row.health || 0);
    }
    if (projections.includes('settings'))
        project.mode = row.project_mode || 'open';
    if (projections.includes('favorites')) project.favorite = row.favorite;
    if (projections.includes('features'))
        project.featureCount = Number(row.number_of_features) || 0;
    if (projections.includes('usage'))
        project.lastReportedFlagUsage = row.last_usage;
    if (projections.includes('activity'))
        project.lastUpdatedAt = row.last_updated;
    return project;
};

const mapProjectForInsights = (row): ProjectForInsights => {
    return {
        id: row.id,
        health: row.health,
        featureCount: Number(row.number_of_features) || 0,
        staleFeatureCount: Number(row.stale_feature_count) || 0,
        potentiallyStaleFeatureCount:
            Number(row.potentially_stale_feature_count) || 0,
        memberCount: Number(row.number_of_users) || 0,
        avgTimeToProduction: row.avg_time_to_prod_current_window || 0,
        technicalDebt: 100 - (row.health || 0),
    };
};

export class ProjectReadModel implements IProjectReadModel {
    private db: Db;

    private timer: Function;

    private isOss: boolean;

    constructor(
        db: Db,
        { eventBus, isOss }: Pick<IUnleashConfig, 'eventBus' | 'isOss'>,
    ) {
        this.db = db;
        this.isOss = isOss;
        this.timer = (action) =>
            metricsHelper.wrapTimer(eventBus, DB_TIME, {
                store: 'project',
                action,
            });
    }

    async getFeatureProject(
        featureName: string,
    ): Promise<{ project: string; createdAt: Date } | null> {
        const result = await this.db<{ project: string; created_at: Date }>(
            'features',
        )
            .join('projects', 'features.project', '=', 'projects.id')
            .select('features.project', 'projects.created_at')
            .where('features.name', featureName)
            .first();

        if (!result) return null;

        return { project: result.project, createdAt: result.created_at };
    }

    async getProjectsForAdminUi(
        query?: IProjectQuery & IProjectsQuery,
        userId?: number,
    ): Promise<ProjectForUi[]>;
    async getProjectsForAdminUi(
        query: (IProjectQuery & IProjectsQuery) | undefined,
        userId: number | undefined,
        projections: ProjectProjections,
    ): Promise<ProjectListing[]>;
    async getProjectsForAdminUi(
        query?: IProjectQuery & IProjectsQuery,
        userId?: number,
        projections = parseProjectProjections(undefined),
    ): Promise<ProjectListing[]> {
        const projectTimer = this.timer('getProjectsForAdminUi');
        const projects = this.db(TABLE)
            .select(
                'projects.id',
                'projects.name',
                'projects.description',
                'projects.created_at',
                'projects.archived_at',
            )
            .orderBy('projects.name', 'asc');

        if (query?.archived === true) {
            projects.whereNot(`${TABLE}.archived_at`, null);
        } else {
            projects.where(`${TABLE}.archived_at`, null);
        }

        if (query?.id) {
            projects.where(`${TABLE}.id`, query.id);
        }
        if (query?.ids) {
            projects.whereIn(`${TABLE}.id`, query.ids);
        }

        const groupByColumns = ['projects.id'];
        const aggregate =
            projections.includes('features') ||
            projections.includes('usage') ||
            projections.includes('activity');
        if (aggregate) {
            projects.leftJoin('features', 'features.project', 'projects.id');
        }
        if (projections.includes('features')) {
            projects.select(
                this.db.raw(
                    'count(DISTINCT features.name) FILTER (WHERE features.archived_at is null) AS number_of_features',
                ),
            );
        }
        if (projections.includes('usage')) {
            projects
                .leftJoin(
                    'last_seen_at_metrics',
                    'features.name',
                    'last_seen_at_metrics.feature_name',
                )
                .max('last_seen_at_metrics.last_seen_at as last_usage');
        }
        if (projections.includes('activity')) {
            projects
                .with('latest_events', (qb) => {
                    qb.select('project', 'feature_name')
                        .max('created_at as last_updated')
                        .whereNotNull('feature_name')
                        .from('events')
                        .groupBy('project', 'feature_name');
                })
                .leftJoin('latest_events', (join) => {
                    join.on(
                        'latest_events.feature_name',
                        '=',
                        'features.name',
                    ).andOn('latest_events.project', '=', 'projects.id');
                })
                .max('latest_events.last_updated as last_updated');
        }
        if (projections.includes('health')) projects.select('projects.health');
        if (projections.includes('settings')) {
            projects
                .leftJoin(
                    'project_settings',
                    'project_settings.project',
                    'projects.id',
                )
                .select('project_settings.project_mode');
            groupByColumns.push('project_settings.project_mode');
        }
        if (userId && projections.includes('favorites')) {
            projects
                .leftJoin('favorite_projects', function () {
                    this.on(
                        'favorite_projects.project',
                        'projects.id',
                    ).andOnVal('favorite_projects.user_id', '=', userId);
                })
                .select(
                    this.db.raw(
                        'favorite_projects.project is not null as favorite',
                    ),
                );
            groupByColumns.push('favorite_projects.project');
        }
        if (aggregate) projects.groupBy(groupByColumns);

        const rows = await projects;
        const result = rows.map((row) => mapProjectForUi(row, projections));
        projectTimer();

        if (projections.includes('members')) {
            const memberCount = await this.getMembersCount();
            const memberMap = new Map(
                memberCount.map((c) => [c.project, Number(c.count)]),
            );
            for (const project of result) {
                project.memberCount = memberMap.get(project.id) || 0;
            }
        }
        return result;
    }

    async getProjectsForInsights(
        query?: IProjectQuery,
    ): Promise<ProjectForInsights[]> {
        const projectTimer = this.timer('getProjectsForInsights');
        let projects = this.db(TABLE)
            .leftJoin('features', 'features.project', 'projects.id')
            .leftJoin('project_stats', 'project_stats.project', 'projects.id')
            .orderBy('projects.name', 'asc');

        if (query?.archived === true) {
            projects = projects.whereNot(`${TABLE}.archived_at`, null);
        } else {
            projects = projects.where(`${TABLE}.archived_at`, null);
        }

        if (query?.id) {
            projects = projects.where(`${TABLE}.id`, query.id);
        }

        const selectColumns = [
            this.db.raw(
                'projects.id, projects.health, ' +
                    'count(features.name) FILTER (WHERE features.archived_at is null) AS number_of_features, ' +
                    'count(features.name) FILTER (WHERE features.archived_at is null and features.stale IS TRUE) AS stale_feature_count, ' +
                    'count(features.name) FILTER (WHERE features.archived_at is null and features.potentially_stale IS TRUE and features.stale IS FALSE) AS potentially_stale_feature_count',
            ),
            'project_stats.avg_time_to_prod_current_window',
            'projects.archived_at',
        ] as (string | Raw<any>)[];

        const groupByColumns = [
            'projects.id',
            'project_stats.avg_time_to_prod_current_window',
        ];

        const projectAndFeatureCount = await projects
            .select(selectColumns)
            .groupBy(groupByColumns);

        const projectsWithFeatureCount = projectAndFeatureCount.map(
            mapProjectForInsights,
        );
        projectTimer();

        const memberCount = await this.getMembersCount();
        const memberMap = new Map<string, number>(
            memberCount.map((c) => [c.project, Number(c.count)]),
        );

        return projectsWithFeatureCount.map((projectWithCount) => {
            return {
                ...projectWithCount,
                memberCount: memberMap.get(projectWithCount.id) || 0,
            };
        });
    }

    private async getMembersCount(): Promise<IProjectMembersCount[]> {
        const memberTimer = this.timer('getMembersCount');
        const membersQuery = this.db
            .select('user_id', 'project')
            .from('role_user')
            .leftJoin('roles', 'role_user.role_id', 'roles.id')
            .where((builder) => builder.whereNot('type', 'root'))
            .union((queryBuilder) => {
                queryBuilder
                    .select('user_id', 'project')
                    .from('group_role')
                    .leftJoin(
                        'group_user',
                        'group_user.group_id',
                        'group_role.group_id',
                    );
            })
            .as('query');

        const members = await this.db
            .select('project')
            .from(membersQuery)
            .groupBy('project')
            .count('user_id');

        memberTimer();
        return members;
    }

    async getProjectsByUser(userId: number): Promise<string[]> {
        const projectsQuery = this.db
            .select('role_user.project')
            .from('role_user')
            .leftJoin('roles', 'role_user.role_id', 'roles.id')
            .leftJoin('projects', 'role_user.project', 'projects.id')
            .where('user_id', userId)
            .andWhere('projects.archived_at', null)
            .union((queryBuilder) => {
                queryBuilder
                    .select('group_role.project')
                    .from('group_role')
                    .leftJoin(
                        'group_user',
                        'group_user.group_id',
                        'group_role.group_id',
                    )
                    .leftJoin('projects', 'group_role.project', 'projects.id')
                    .where('group_user.user_id', userId)
                    .andWhere('projects.archived_at', null);
            })
            .as('query');

        const projects = await this.db
            .from(projectsQuery)
            .modify(this.onlyDefaultProjectInOss)
            .pluck('project');
        return projects;
    }

    async getProjectsFavoritedByUser(userId: number): Promise<string[]> {
        const favoritedProjects = await this.db
            .select('favorite_projects.project')
            .from('favorite_projects')
            .leftJoin('projects', 'favorite_projects.project', 'projects.id')
            .where('favorite_projects.user_id', userId)
            .andWhere('projects.archived_at', null)
            .modify(this.onlyDefaultProjectInOss)
            .pluck('project');

        return favoritedProjects;
    }

    private onlyDefaultProjectInOss = (query: Knex.QueryBuilder): void => {
        if (this.isOss) {
            query.where('project', 'default');
        }
    };
}
