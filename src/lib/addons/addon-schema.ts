import joi from 'joi';
import { nameType } from '../routes/util.js';
import { tagTypeSchema } from '../services/tag-type-schema.js';
import { installationDefinitionSchema } from './installation-definition-schema.js';

export const addonDefinitionSchema = joi.object().keys({
    name: nameType,
    displayName: joi.string(),
    documentationUrl: joi.string().uri({ scheme: [/https?/] }),
    description: joi.string().allow(''),
    howTo: joi.string().optional().allow(''),
    deprecated: joi.string().optional().allow(''),
    parameters: joi
        .array()
        .optional()
        .items(
            joi.object().keys({
                name: joi.string().required(),
                displayName: joi.string().required(),
                type: joi.string().required(),
                description: joi.string(),
                placeholder: joi.string().allow(''),
                required: joi.boolean().default(false),
                sensitive: joi.boolean().default(false),
            }),
        ),
    events: joi.array().optional().items(joi.string()),
    tagTypes: joi.array().optional().items(tagTypeSchema),
    installation: installationDefinitionSchema.optional(),
    serverInstallation: joi
        .object()
        .keys({
            path: joi.string().uri({ relativeOnly: true }).required(),
            title: joi.string().optional(),
            helpText: joi.string().optional(),
        })
        .optional(),
    fixedEvents: joi.boolean().optional(),
    environmentIndependent: joi.boolean().optional(),
    sections: joi
        .array()
        .optional()
        .items(
            joi.object().keys({
                id: joi.string().required(),
                title: joi.string().required(),
                fields: joi.array().items(joi.string()).min(1).required(),
            }),
        )
        .min(1),
    alerts: joi
        .array()
        .optional()
        .items(
            joi.object().keys({
                type: joi.string().valid('success', 'info', 'warning', 'error'),
                text: joi.string().required(),
                link: joi
                    .object()
                    .keys({
                        url: joi.string().uri().required(),
                        title: joi.string().allow(null).optional(),
                    })
                    .optional(),
            }),
        ),
});
