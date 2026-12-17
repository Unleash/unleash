export interface IDynamicConfigReadModel {
    existsByName(name: string): Promise<boolean>;
}
