import memoizee from 'memoizee';
import joi from 'joi';
const { ValidationError } = joi;
import lodash from 'lodash';
const { isEqual } = lodash;
import { getAddons, type IAddonProviders } from '../addons/index.js';
import type Addon from '../addons/addon.js';
import {
    AddonConfigCreatedEvent,
    AddonConfigDeletedEvent,
    AddonConfigUpdatedEvent,
    type IFlagResolver,
} from '../types/index.js';
import { addonSchema } from './addon-schema.js';
import NameExistsError from '../error/name-exists-error.js';
import type { IFeatureToggleStore } from '../features/feature-toggle/types/feature-toggle-store-type.js';
import type { Logger } from '../logger.js';
import type TagTypeService from '../features/tag-type/tag-type-service.js';
import type {
    IAddon,
    IAddonDto,
    IAddonStore,
} from '../types/stores/addon-store.js';
import {
    type IAuditUser,
    type IUnleashConfig,
    type IUnleashStores,
    SYSTEM_USER_AUDIT,
} from '../types/index.js';
import type {
    IAddonDefinition,
    IAddonOverview,
    IAddonParameterDefinition,
} from '../types/model.js';
import { minutesToMilliseconds } from 'date-fns';
import type EventService from '../features/events/event-service.js';
import { omitKeys } from '../util/index.js';
import {
    BadDataError,
    NotFoundError,
    OperationDeniedError,
} from '../error/index.js';
import type { IntegrationEventsService } from '../features/integration-events/integration-events-service.js';
import { type IEvent, type IEventType, IEventTypes } from '../events/index.js';
import { validateUrl } from '../http/index.js';
const MASKED_VALUE = '*****';

const WILDCARD_OPTION = '*';

const KVP_TYPE = 'keyvaluepairs';
const ARRAY_TYPE = 'array';
const OBJECT_ARRAY_TYPE = 'objectarray';

interface ISensitiveParams {
    [key: string]: string[];
}
export default class AddonService {
    addonStore: IAddonStore;

    featureToggleStore: IFeatureToggleStore;

    logger: Logger;

    tagTypeService: TagTypeService;

    eventService: EventService;

    addonProviders: IAddonProviders;

    sensitiveParams: ISensitiveParams;

    flagResolver: IFlagResolver;

    fetchAddonConfigs: (() => Promise<IAddon[]>) &
        memoizee.Memoized<() => Promise<IAddon[]>>;

    private eventHandlers: Map<IEventType, (event: IEvent) => Promise<void>>;

    private allowPrivateUrls: boolean;

    private allowList: string[];

    constructor(
        {
            addonStore,
            featureToggleStore,
        }: Pick<IUnleashStores, 'addonStore' | 'featureToggleStore'>,
        {
            getLogger,
            server,
            flagResolver,
            eventBus,
            allowPrivateUrlInIntegration,
            allowListIntegration,
        }: Pick<
            IUnleashConfig,
            | 'getLogger'
            | 'server'
            | 'flagResolver'
            | 'eventBus'
            | 'allowPrivateUrlInIntegration'
            | 'allowListIntegration'
        >,
        tagTypeService: TagTypeService,
        eventService: EventService,
        integrationEventsService: IntegrationEventsService,
        addons?: IAddonProviders,
    ) {
        this.addonStore = addonStore;
        this.featureToggleStore = featureToggleStore;
        this.logger = getLogger('services/addon-service.js');
        this.tagTypeService = tagTypeService;
        this.eventService = eventService;
        this.eventHandlers = new Map();
        this.allowPrivateUrls = allowPrivateUrlInIntegration ?? false;
        this.allowList = allowListIntegration ?? [];
        this.flagResolver = flagResolver;

        this.addonProviders =
            addons ||
            getAddons({
                getLogger,
                unleashUrl: server.unleashUrl,
                integrationEventsService,
                flagResolver,
                eventBus,
                allowPrivateUrls: allowPrivateUrlInIntegration,
                allowList: allowListIntegration,
            });
        this.sensitiveParams = this.loadSensitiveParams(this.addonProviders);
        if (addonStore) {
            this.registerEventHandler();
        }

        // Memoized private function
        this.fetchAddonConfigs = memoizee(
            async () => addonStore.getAll({ enabled: true }),
            {
                promise: true,
                maxAge: minutesToMilliseconds(1),
            },
        );
    }

    loadSensitiveParams(addonProviders: IAddonProviders): ISensitiveParams {
        const providerDefinitions = Object.values(addonProviders).map(
            (p) => p.definition,
        );
        return providerDefinitions.reduce((obj, definition) => {
            const sensitiveParams = definition.parameters
                ?.filter((p) => p.sensitive)
                .map((p) => p.name);

            obj[definition.name] = sensitiveParams;
            return obj;
        }, Object.create<Record<string, any>>(null));
    }

    registerProvider(provider: Addon): void {
        if (this.addonProviders[provider.name]) {
            this.logger.error(
                `Addon provider "${provider.name}" is already registered`,
            );
            return;
        }
        this.addonProviders[provider.name] = provider;
        this.sensitiveParams = this.loadSensitiveParams(this.addonProviders);
    }

    getProvider(name: string): Addon {
        if (!this.addonProviders[name]) {
            throw new NotFoundError(`Could not find provider ${name}`);
        }
        return this.addonProviders[name];
    }

    registerEventHandler(): void {
        IEventTypes.forEach((eventName) => {
            const handler = this.handleEvent(eventName);
            this.eventHandlers.set(eventName, handler);
            this.eventService.onEvent(eventName, handler);
        });
    }

    handleEvent(eventName: string): (event: IEvent) => Promise<void> {
        const { addonProviders } = this;
        return async (event) => {
            const addonInstances = await this.fetchAddonConfigs();
            const tasks = addonInstances
                .filter((addon) => addon.events.includes(eventName))
                .filter(
                    (addon) =>
                        !event.project ||
                        !addon.projects ||
                        addon.projects.length === 0 ||
                        addon.projects[0] === WILDCARD_OPTION ||
                        addon.projects.includes(event.project),
                )
                .filter(
                    (addon) =>
                        !event.environment ||
                        !addon.environments ||
                        addon.environments.length === 0 ||
                        addon.environments[0] === WILDCARD_OPTION ||
                        addon.environments.includes(event.environment),
                )
                .filter((addon) => addonProviders[addon.provider])
                .filter((addon) => this.isProviderEnabled(addon.provider))
                .filter((addon) => !this.isIntegrationDisabled(addon.provider))
                .map((addon) =>
                    addonProviders[addon.provider].handleEvent(
                        event,
                        addon.parameters,
                        addon.id,
                    ),
                );
            await Promise.all(tasks);
        };
    }

    // Should be used by the controller.
    async getAddons(projectId?: string): Promise<IAddon[]> {
        let addonConfigs = await this.addonStore.getAll();

        if (projectId) {
            addonConfigs = addonConfigs.filter(
                (addon) =>
                    addon.projects?.length === 1 &&
                    addon.projects[0] === projectId,
            );
        }

        return addonConfigs.map((a) => this.filterSensitiveFields(a));
    }

    private validateAddonBelongsToProject(
        addon: IAddon,
        project: string | undefined,
    ): void {
        const { projects } = addon;

        if (!project) return;
        if (projects?.length === 1 && projects[0] === project) return;

        throw new NotFoundError(
            `Could not find integration ${addon.id} in project ${project}`,
        );
    }

    filterSensitiveFields(addonConfig: IAddon): IAddon {
        const { sensitiveParams } = this;
        const a = { ...addonConfig };
        a.parameters = Object.keys(a.parameters).reduce((obj, paramKey) => {
            if (sensitiveParams[a.provider].includes(paramKey)) {
                obj[paramKey] = MASKED_VALUE;
            } else {
                obj[paramKey] = a.parameters[paramKey];
            }

            return obj;
        }, Object.create<Record<string, unknown>>(null));
        return a;
    }

    async getAddon(id: number): Promise<IAddon> {
        const addonConfig = await this.addonStore.get(id);
        if (addonConfig === undefined) {
            throw new NotFoundError();
        }
        return this.filterSensitiveFields(addonConfig);
    }

    async getAddonRaw(id: number): Promise<IAddon> {
        const addonConfig = await this.addonStore.get(id);
        if (addonConfig === undefined) {
            throw new NotFoundError();
        }
        return addonConfig;
    }

    getProviderDefinitions(): IAddonDefinition[] {
        const { addonProviders } = this;
        return Object.values(addonProviders).map((p) => p.definition);
    }

    async getAddonsOverview(projectId?: string): Promise<IAddonOverview> {
        const addons = await this.getAddons(projectId);

        return {
            addons: addons.filter((addon) =>
                this.isProviderEnabled(addon.provider),
            ),
            providers: this.getProviderDefinitions()
                .filter((provider) => this.isProviderEnabled(provider.name))
                .map((provider) => ({
                    ...provider,
                    disabled: this.isIntegrationDisabled(provider.name),
                })),
        };
    }

    private isProviderEnabled(provider: string): boolean {
        const flag = this.addonProviders[provider]?.flag;
        return !flag || this.flagResolver.isEnabled(flag);
    }

    private isIntegrationDisabled(provider: string): boolean {
        return this.flagResolver.isEnabled('disableIntegrations', {
            integration: provider,
        });
    }

    async addTagTypes(providerName: string): Promise<void> {
        const provider = this.addonProviders[providerName];
        if (provider) {
            const tagTypes = provider.definition.tagTypes || [];
            const createTags = tagTypes.map(async (tagType) => {
                try {
                    await this.tagTypeService.validateUnique(tagType.name);
                    await this.tagTypeService.createTagType(
                        tagType,
                        SYSTEM_USER_AUDIT,
                    );
                } catch (err) {
                    if (!(err instanceof NameExistsError)) {
                        this.logger.error(err);
                    }
                }
            });
            await Promise.all(createTags);
        }
        return Promise.resolve();
    }

    private async prepareAddonConfig(
        data: IAddonDto,
        project?: string,
    ): Promise<IAddonDto> {
        const addonConfig = await addonSchema.validateAsync(data);
        if (project) {
            addonConfig.projects = [project];
        }
        await this.validateKnownProvider(addonConfig);
        this.validateProviderEnabled(addonConfig);
        if (this.isIntegrationDisabled(addonConfig.provider)) {
            throw new OperationDeniedError(
                'This integration is currently unavailable.',
            );
        }
        this.applyProviderOwnedValues(addonConfig);
        this.validateEventsOfferedByProvider(addonConfig);
        await this.validateRequiredParameters(addonConfig);
        this.validateParameterTypes(addonConfig);
        addonConfig.parameters = this.trimKvpKeys(addonConfig);
        await this.validateUrlParameter(addonConfig);
        return addonConfig;
    }

    async createAddon(
        data: IAddonDto,
        auditUser: IAuditUser,
        project?: string,
    ): Promise<IAddon> {
        const addonConfig = await this.prepareAddonConfig(data, project);
        const addon = this.addonProviders[addonConfig.provider];
        if (addon.definition.deprecated) {
            throw new BadDataError(addon.definition.deprecated);
        }

        const createdAddon = await this.addonStore.insert(addonConfig);
        await this.addTagTypes(createdAddon.provider);

        this.logger.info(
            `User ${auditUser.username} created addon ${addonConfig.provider}`,
        );

        await this.eventService.storeEvent(
            new AddonConfigCreatedEvent({
                data: omitKeys(createdAddon, 'parameters'),
                auditUser,
            }),
        );

        return this.filterSensitiveFields(createdAddon);
    }

    async updateAddon(
        id: number,
        data: IAddonDto,
        auditUser: IAuditUser,
        project?: string,
    ): Promise<IAddon> {
        const existingConfig = await this.addonStore.get(id);
        if (existingConfig === undefined) {
            throw new NotFoundError();
        } // because getting an early 404 here makes more sense
        this.validateAddonBelongsToProject(existingConfig, project);
        if (data.provider !== existingConfig.provider) {
            throw new BadDataError(
                `An integration's type cannot be changed. To use ${data.provider}, create a new integration.`,
            );
        }
        const addonConfig = await this.prepareAddonConfig(data, project);
        this.validateSecretsSentWithChangedUrl(existingConfig, addonConfig);
        if (this.sensitiveParams[addonConfig.provider].length > 0) {
            addonConfig.parameters = Object.keys(addonConfig.parameters).reduce(
                (params, key) => {
                    if (addonConfig.parameters[key] === MASKED_VALUE) {
                        params[key] = existingConfig.parameters[key];
                    } else {
                        params[key] = addonConfig.parameters[key];
                    }
                    return params;
                },
                Object.create<Record<string, unknown>>(null),
            );
        }
        const result = await this.addonStore.update(id, addonConfig);
        const eventData: Record<string, unknown> = omitKeys(
            result,
            'parameters',
        );
        const changedParameters = this.getChangedKeys(existingConfig, result);
        if (changedParameters.length > 0) {
            eventData.changedParameters = changedParameters;
        }
        await this.eventService.storeEvent(
            new AddonConfigUpdatedEvent({
                preData: omitKeys(existingConfig, 'parameters'),
                data: eventData,
                auditUser,
            }),
        );
        this.logger.info(`User ${auditUser} updated addon ${id}`);
        return this.filterSensitiveFields(result);
    }

    async syncAddonParameters(
        id: number,
        auditUser: IAuditUser,
    ): Promise<IAddon> {
        const addonConfig = await this.addonStore.get(id);
        if (addonConfig === undefined) {
            throw new NotFoundError();
        }
        const addon = this.addonProviders[addonConfig.provider];
        const newParameters = await addon.syncParameters(
            addonConfig.parameters,
        );
        const newAddonConfig = this.filterSensitiveFields({
            ...addonConfig,
            parameters: newParameters,
        });
        return await this.updateAddon(id, newAddonConfig, auditUser);
    }

    async removeAddon(
        id: number,
        auditUser: IAuditUser,
        project?: string,
    ): Promise<void> {
        const existingConfig = await this.addonStore.get(id);
        if (existingConfig === undefined) {
            /// No config, no need to delete
            return;
        }
        this.validateAddonBelongsToProject(existingConfig, project);
        await this.addonStore.delete(id);
        await this.eventService.storeEvent(
            new AddonConfigDeletedEvent({
                preData: omitKeys(existingConfig, 'parameters'),
                auditUser,
            }),
        );
        this.logger.info(`User ${auditUser} removed addon ${id}`);
    }

    async validateKnownProvider(config: Partial<IAddonDto>): Promise<boolean> {
        if (!config.provider) {
            throw new ValidationError(
                'No addon provider supplied. The property was either missing or an empty value.',
                [],
                undefined,
            );
        }

        const p = this.addonProviders[config.provider];
        if (!p) {
            throw new ValidationError(
                `Unknown addon provider ${config.provider}`,
                [],
                undefined,
            );
        } else {
            return true;
        }
    }

    // eslint-disable-next-line @typescript-eslint/explicit-module-boundary-types
    validateProviderEnabled({ provider }: Pick<IAddonDto, 'provider'>): void {
        if (!this.isProviderEnabled(provider)) {
            const { displayName } = this.addonProviders[provider].definition;
            throw new BadDataError(
                `The ${displayName} integration is disabled because the controlling feature flag is turned off.`,
            );
        }
    }

    private applyProviderOwnedValues(addonConfig: IAddonDto): void {
        const {
            displayName,
            fixedEvents,
            environmentIndependent,
            events = [],
        } = this.addonProviders[addonConfig.provider].definition;
        const sent = addonConfig.events ?? [];
        if (fixedEvents && !this.isSameSet(sent, events)) {
            this.logger.warn(
                `The ${displayName} integration always listens to ${JSON.stringify(events)}. Saving those instead of the ${sent.length} events sent.`,
            );
            addonConfig.events = events;
        }
        if (environmentIndependent && addonConfig.environments?.length) {
            this.logger.warn(
                `The ${displayName} integration does not filter by environment. Saving [] instead of the ${addonConfig.environments.length} environments sent.`,
            );
            addonConfig.environments = [];
        }
    }

    private isSameSet(sent: string[], expected: string[]): boolean {
        if (sent.length !== expected.length) return false;
        const expectedSet = new Set(expected);
        return (
            new Set(sent).size === expectedSet.size &&
            sent.every((item) => expectedSet.has(item))
        );
    }

    private validateEventsOfferedByProvider({
        provider,
        events = [],
    }: Pick<IAddonDto, 'provider' | 'events'>): void {
        const { displayName, events: offered = [] } =
            this.addonProviders[provider].definition;
        const unoffered = events.filter((event) => !offered.includes(event));
        if (unoffered.length > 0) {
            throw new BadDataError(
                `The ${displayName} integration does not support these events: ${unoffered.map((event) => `"${event}"`).join(', ')}.`,
            );
        }
    }

    private validateSecretsSentWithChangedUrl(
        existingConfig: IAddon,
        { provider, parameters }: Pick<IAddonDto, 'provider' | 'parameters'>,
    ): void {
        const parameterDefinitions =
            this.addonProviders[provider].definition.parameters ?? [];

        const hasNewValue = (name: string) =>
            parameters[name] !== MASKED_VALUE &&
            parameters[name] !== existingConfig.parameters[name];

        const changedUrls = parameterDefinitions.filter(
            ({ name, type }) => type === 'url' && hasNewValue(name),
        );

        if (changedUrls.length === 0) {
            return;
        }

        const maskedSecrets = parameterDefinitions.filter(
            ({ name, sensitive }) =>
                sensitive && parameters[name] === MASKED_VALUE,
        );

        if (maskedSecrets.length > 0) {
            const quotedList = (definitions: IAddonParameterDefinition[]) =>
                new Intl.ListFormat('en', { type: 'conjunction' }).format(
                    definitions.map(({ displayName }) => `"${displayName}"`),
                );
            throw new BadDataError(
                `To change ${quotedList(changedUrls)}, also enter ${quotedList(maskedSecrets)} again.`,
            );
        }
    }

    async validateRequiredParameters({
        provider,
        parameters,
    }): Promise<boolean> {
        const providerDefinition = this.addonProviders[provider].definition;

        const requiredParamsMissing =
            providerDefinition.parameters
                ?.filter((p) => p.required)
                .map((p) => p.name)
                .filter((requiredParam) => {
                    const value = parameters[requiredParam];
                    return (
                        value === undefined ||
                        (typeof value === 'string' && value.trim() === '')
                    );
                }) || [];
        if (requiredParamsMissing.length > 0) {
            throw new ValidationError(
                `Missing required parameters: ${requiredParamsMissing.join(
                    ',',
                )} `,
                [],
                undefined,
            );
        }
        return true;
    }

    private getProviderParamNamesOfType = (provider, type: string) =>
        this.addonProviders[provider].definition.parameters
            ?.filter((p) => p.type === type)
            .map((p) => p.name);

    private getProviderParamTypes = (provider): Map<string, string> =>
        new Map(
            this.addonProviders[provider].definition.parameters?.map((p) => [
                p.name,
                p.type,
            ]),
        );

    private getChangedKeys(before: IAddon, after: IAddon): string[] {
        const parameterNames = Array.from(
            this.getProviderParamTypes(after.provider).keys(),
        );
        return parameterNames.filter(
            (name) => !isEqual(before.parameters[name], after.parameters[name]),
        );
    }

    validateParameterTypes({ provider, parameters }): void {
        const paramTypes = this.getProviderParamTypes(provider);

        for (const [name, value] of Object.entries(parameters)) {
            const isArray = Array.isArray(value);
            const isObject =
                typeof value === 'object' && value !== null && !isArray;

            switch (paramTypes.get(name)) {
                case KVP_TYPE:
                    if (!isObject) {
                        throw new BadDataError(
                            `Parameter "${name}" must be an object of key-value pairs.`,
                        );
                    }
                    break;
                case ARRAY_TYPE:
                    if (!isArray || value.some((i) => typeof i !== 'string')) {
                        throw new BadDataError(
                            `Parameter "${name}" must be an array of strings.`,
                        );
                    }
                    break;
                case OBJECT_ARRAY_TYPE:
                    if (
                        !isArray ||
                        value.some(
                            (i) =>
                                typeof i !== 'object' ||
                                i === null ||
                                Array.isArray(i),
                        )
                    ) {
                        throw new BadDataError(
                            `Parameter "${name}" must be an array of objects.`,
                        );
                    }
                    break;
                default:
                    if (isObject || isArray) {
                        throw new BadDataError(
                            `Parameter "${name}" does not accept objects or arrays.`,
                        );
                    }
            }
        }
    }

    trimKvpKeys({ provider, parameters }): Record<string, unknown> {
        const kvpParamNames = this.getProviderParamNamesOfType(
            provider,
            KVP_TYPE,
        );
        if (!kvpParamNames) return parameters;

        const cleaned = { ...parameters };
        for (const name of kvpParamNames) {
            const inputParam = parameters[name];
            if (!inputParam) continue;

            const trimmed = Object.fromEntries(
                Object.entries(inputParam).map(([key, value]) => [
                    key.trim(),
                    value,
                ]),
            );

            // If the key count after trimming is different, there must have been dupes.
            if (
                Object.keys(trimmed).length !== Object.keys(inputParam).length
            ) {
                throw new BadDataError(
                    `Parameter "${name}" has keys that are duplicates once surrounding whitespace is removed.`,
                );
            }
            cleaned[name] = trimmed;
        }

        return cleaned;
    }

    async validateUrlParameter({ parameters }): Promise<void> {
        if (parameters?.url && parameters.url !== MASKED_VALUE) {
            await validateUrl(parameters.url, {
                allowList: { hosts: this.allowList, suffixes: [] },
                allowPrivateNetworkUrls: this.allowPrivateUrls,
            }); // This will throw ValidationError if it fails
        }
    }

    destroy(): void {
        this.eventHandlers.forEach((handler, eventName) => {
            try {
                this.eventService.off(eventName, handler);
            } catch (error) {
                this.logger.debug(
                    `Failed to remove event handler for ${eventName}:`,
                    error,
                );
            }
        });
        this.eventHandlers.clear();

        Object.values(this.addonProviders).forEach((addon) => {
            addon.destroy?.();
        });
    }
}
