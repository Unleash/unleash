import type {
    IClientApplication,
    IClientApplications,
    IClientApplicationsSearchParams,
    IClientApplicationsStore,
    ICreateClientApplication,
} from '../../lib/types/stores/client-applications-store.js';
import NotFoundError from '../../lib/error/notfound-error.js';
import NameExistsError from '../../lib/error/name-exists-error.js';
import type { IApplicationOverview } from '../../lib/features/metrics/instance/models.js';

export default class FakeClientApplicationsStore
    implements IClientApplicationsStore
{
    apps: IClientApplication[] = [];

    async bulkUpsert(details: Partial<IClientApplication>[]): Promise<void> {
        details.forEach((d) => {
            // @ts-expect-error
            this.apps.push({ ...d, strategies: d.strategies ?? [] });
        });
    }

    async delete(key: string): Promise<void> {
        this.apps.splice(
            this.apps.findIndex((a) => a.appName === key),
            1,
        );
    }

    async deleteAll(): Promise<void> {
        this.apps = [];
    }

    async deleteApplication(appName: string): Promise<void> {
        return this.delete(appName);
    }

    destroy(): void {}

    async exists(key: string): Promise<boolean> {
        return this.apps.some((a) => a.appName === key);
    }

    async get(key: string): Promise<IClientApplication> {
        const app = this.apps.find((a) => a.appName === key);
        if (app) {
            return app;
        }
        throw new NotFoundError(
            `Could not find application with appName: ${key}`,
        );
    }

    async getAll(): Promise<IClientApplication[]> {
        return this.apps;
    }

    async getApplication(appName: string): Promise<IClientApplication> {
        return this.get(appName);
    }

    async getApplications(
        _query: IClientApplicationsSearchParams,
    ): Promise<IClientApplications> {
        return {
            applications: this.apps,
            total: this.apps.length,
        };
    }

    async getUnannounced(): Promise<IClientApplication[]> {
        return this.apps.filter((a) => !a.announced);
    }

    async setUnannouncedToAnnounced(): Promise<IClientApplication[]> {
        this.apps = this.apps.map((a) => ({ ...a, announced: true }));
        return this.apps;
    }

    async upsert(details: Partial<IClientApplication>): Promise<void> {
        await this.delete(details.appName!!);
        return this.bulkUpsert([details]);
    }

    getApplicationOverview(_appName: string): Promise<IApplicationOverview> {
        throw new Error('Method not implemented.');
    }

    mapApplicationOverviewData(
        rows: any[],
        existingStrategies: string[],
    ): IApplicationOverview {
        throw new Error('Method not implemented.');
    }

    async removeInactiveApplications(): Promise<number> {
        return 0;
    }

    async create(
        application: ICreateClientApplication,
    ): Promise<IClientApplication> {
        if (this.apps.some((app) => app.appName === application.appName)) {
            throw new NameExistsError(
                `An application named "${application.appName}" already exists`,
            );
        }
        const created = {
            ...application,
            createdAt: new Date(),
            announced: true,
            strategies: [],
        } as unknown as IClientApplication;
        this.apps.push(created);
        return created;
    }
}
