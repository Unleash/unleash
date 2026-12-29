import type { OpenAPIV3 } from 'openapi-types';
import type { ProjectionDefinitions } from '../../util/parse-projections.js';

export const projectionsParameter = (
    definitions: ProjectionDefinitions,
): OpenAPIV3.ParameterObject => {
    const entries = Object.entries(definitions);
    return {
        name: 'projections',
        in: 'query',
        required: false,
        description: [
            'Include a projection by name or prefix it with `-` to skip it. Separate overrides with commas. Base fields are always returned and unmentioned projections keep their defaults. Invalid or repeated selections use all endpoint defaults.',
            ...entries.map(
                ([name, config]) =>
                    `- \`${name}\` (default ${config.default ? 'on' : 'off'}) ${config.description}`,
            ),
        ].join('\n\n'),
        schema: {
            anyOf: [
                { type: 'string' },
                // Let repeated query parameters reach the parser for fallback.
                { type: 'array', items: { type: 'string' } },
            ],
        },
        example: entries
            .map(([name, config]) => (config.default ? `-${name}` : name))
            .join(','),
    };
};
