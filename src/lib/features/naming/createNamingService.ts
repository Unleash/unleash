import type { Db } from '../../db/db.js';
import FakeProjectStore from '../../../test/fixtures/fake-project-store.js';
import type { IUnleashConfig } from '../../types/index.js';
import { FakeDynamicConfigReadModel } from '../dynamic-config/fake-dynamic-config-read-model.js';
import { FakeFeaturesReadModel } from '../feature-toggle/fakes/fake-features-read-model.js';
import { FeaturesReadModel } from '../feature-toggle/features-read-model.js';
import ProjectStore from '../project/project-store.js';
import { NamingService, type NamingDependencies } from './naming-service.js';

export const createNamingService = (
    db: Db,
    config: IUnleashConfig,
): NamingService =>
    new NamingService({
        projectStore: new ProjectStore(db, config.eventBus, config),
        featuresReadModel: new FeaturesReadModel(db),
        // TODO: read from the database once configurations are stored there; until then we accept the risk that a flag can take a configuration's name
        dynamicConfigReadModel: new FakeDynamicConfigReadModel(),
    });

export const createFakeNamingService = ({
    projectStore = new FakeProjectStore(),
    featuresReadModel = new FakeFeaturesReadModel(),
    dynamicConfigReadModel = new FakeDynamicConfigReadModel(),
}: Partial<NamingDependencies> = {}): NamingService =>
    new NamingService({
        projectStore,
        featuresReadModel,
        dynamicConfigReadModel,
    });
