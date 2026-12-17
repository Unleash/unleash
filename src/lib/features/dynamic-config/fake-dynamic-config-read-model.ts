import type { IDynamicConfigReadModel } from './dynamic-config-read-model-type.js';

export class FakeDynamicConfigReadModel implements IDynamicConfigReadModel {
    private existsValue: boolean;

    constructor({ exists = false }: { exists?: boolean } = {}) {
        this.existsValue = exists;
    }

    existsByName(): Promise<boolean> {
        return Promise.resolve(this.existsValue);
    }
}
