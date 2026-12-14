import type { Db } from '../../db/db.js';
import type EventEmitter from 'node:events';
import type { IUnleashConfig } from '../../types/index.js';
import { CdcConnector } from './cdc-connector.js';
import { CdcDecoder } from './cdc-decoder.js';
import { CdcService } from './cdc-service.js';
import { CdcStore } from './cdc-store.js';
import type { ICdcStore } from './cdc-store-type.js';
import { FakeCdcStore } from './fake-cdc-store.js';

const createService = (
    store: ICdcStore,
    config: IUnleashConfig,
    configurationRevisionService: EventEmitter,
    now: () => number,
) =>
    new CdcService(
        store,
        new CdcConnector(
            store,
            new CdcDecoder(),
            config.getLogger('cdc/cdc-connector.ts'),
            now,
        ),
        configurationRevisionService,
        now,
        config,
    );

export const createCdcService = (
    db: Db,
    config: IUnleashConfig,
    configurationRevisionService: EventEmitter,
    now: () => number,
): CdcService =>
    createService(
        new CdcStore(db, config.db.schema),
        config,
        configurationRevisionService,
        now,
    );

export const createFakeCdcService = (
    config: IUnleashConfig,
    configurationRevisionService: EventEmitter,
    now: () => number,
    store: ICdcStore = new FakeCdcStore(),
): CdcService =>
    createService(store, config, configurationRevisionService, now);
