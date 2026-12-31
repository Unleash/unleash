import type { OpenAPIV3 } from 'openapi-types';
import { projectProjections } from '../../features/project/project-projections.js';
import { projectionsParameter } from '../util/projections-parameter.js';

export const projectsViewQueryParameter: OpenAPIV3.ParameterObject = {
    name: 'view',
    in: 'query',
    required: false,
    description:
        'Experimental: `core` returns id, name, description, createdAt and archivedAt. All projections default to off for this view. Omit view for the full listing with all projections on. Use projections to override either set of defaults.',
    schema: {
        type: 'string',
        enum: ['core'],
    },
    example: 'core',
};

const parameter = projectionsParameter(projectProjections);
export const projectsProjectionsParameter = {
    ...parameter,
    description:
        'The defaults below apply to the full listing. With view=core all projections default to off.\n\n' +
        parameter.description,
    example: '-usage,-activity',
};
