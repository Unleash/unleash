import type { Db } from '../../db/db.js';
import FakeProjectStore from '../../../test/fixtures/fake-project-store.js';
import type { IUnleashConfig } from '../../types/index.js';
import type { IProjectStore } from '../project/project-store-type.js';
import ProjectStore from '../project/project-store.js';
import { NamingService } from './naming-service.js';

export const createNamingService = (
    db: Db,
    config: IUnleashConfig,
): NamingService =>
    new NamingService({
        projectStore: new ProjectStore(db, config.eventBus, config),
    });

export const createFakeNamingService = (
    projectStore: Pick<IProjectStore, 'get'> = new FakeProjectStore(),
): NamingService => new NamingService({ projectStore });
