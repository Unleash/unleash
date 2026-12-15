import type { AddonTypeSchema } from 'openapi';
import { capitalizeFirst } from 'utils/capitalizeFirst';

export const formatProviderName = ({
    name,
    displayName,
}: Partial<Pick<AddonTypeSchema, 'name' | 'displayName'>>): string =>
    displayName || (name ? capitalizeFirst(name) : '');
