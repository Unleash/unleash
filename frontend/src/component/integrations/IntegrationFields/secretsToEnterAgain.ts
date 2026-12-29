import type { AddonParameterSchema, AddonSchema } from 'openapi';
import { MASKED_VALUE } from 'component/integrations/maskedValue';

export const findSecretsToEnterAgain = (
    definitions: AddonParameterSchema[],
    stored: AddonSchema['parameters'],
    current: AddonSchema['parameters'],
): AddonParameterSchema[] => {
    const hasChangedUrl = definitions.some(
        ({ name, type }) =>
            type === 'url' &&
            current[name] !== MASKED_VALUE &&
            current[name] !== stored[name],
    );
    return hasChangedUrl
        ? definitions.filter(
              ({ name, sensitive }) =>
                  sensitive && current[name] === MASKED_VALUE,
          )
        : [];
};
