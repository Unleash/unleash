import type { Db } from '../../db/db.js';
import type { IUnleashConfig } from '../../types/option.js';
import { FakeUserSettingsStore } from './fake-user-settings-store.js';
import { UserSettingsService } from './user-settings-service.js';
import { UserSettingsStore } from './user-settings-store.js';

const now = () => new Date();

export const createUserSettingsService = (
    db: Db,
    config: Pick<IUnleashConfig, 'eventBus' | 'getLogger' | 'flagResolver'>,
) =>
    new UserSettingsService(
        new UserSettingsStore(db, config.eventBus, now),
        config,
    );

export const createFakeUserSettingsService = (
    config: Pick<IUnleashConfig, 'eventBus' | 'getLogger' | 'flagResolver'>,
) => new UserSettingsService(new FakeUserSettingsStore(now), config);
