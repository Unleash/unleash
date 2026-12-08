import type { Db } from '../../db/db.js';
import type { IUnleashConfig } from '../../types/option.js';
import { FakeUserSettingsStore } from './fake-user-settings-store.js';
import { UserSettingsService } from './user-settings-service.js';
import { UserSettingsStore } from './user-settings-store.js';

const now = () => new Date();

export const createUserSettingsService = (
    db: Db,
    { eventBus }: Pick<IUnleashConfig, 'eventBus'>,
) =>
    new UserSettingsService(new UserSettingsStore(db, eventBus, now), eventBus);

export const createFakeUserSettingsService = ({
    eventBus,
}: Pick<IUnleashConfig, 'eventBus'>) =>
    new UserSettingsService(new FakeUserSettingsStore(now), eventBus);
