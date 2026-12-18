import type { OpenAPIV3 } from 'openapi-types';
import type { OpenApiTag } from './openapi-tags.js';

/**
 * Explicit stability declaration for each operation.
 * - release.beta+stable: alpha before beta, beta before stable, stable after.
 * - release.beta only: alpha before beta, beta after (stable is unknown, until someone defines it).
 * - release.stable only: alpha before stable, stable after.
 * - release.alpha: explicitly opt out of cutoffs (remains alpha).
 * Note: legacy endpoints that omit release are temporarily tolerated in validPath,
 * which defers to calculateStability (stable until version 8.1.0, then alpha) until backfill is complete.
 */
export type StabilityRelease =
    | { alpha: true }
    | { beta: StrictXyzVersion }
    | { beta: StrictXyzVersion; stable: StrictXyzVersion }
    | { stable: StrictXyzVersion };

export type StrictXyzVersion =
    | `${bigint}`
    | `${bigint}.${bigint}`
    | `${bigint}.${bigint}.${bigint}`;

/**
 * From `deprecated` on, the operation is marked deprecated in the OpenAPI document.
 * From `removed` on, it is no longer served and is left out of the document.
 * `replacedBy` names what API consumers should use instead.
 */
export type DeprecationRelease =
    | { deprecated?: never; removed?: never; replacedBy?: never }
    | {
          deprecated: StrictXyzVersion;
          removed: StrictXyzVersion;
          replacedBy?: string;
      };

export type ApiOperation<Tag = OpenApiTag> = Omit<
    OpenAPIV3.OperationObject,
    'tags' | 'deprecated'
> & {
    operationId: string;
    tags: [Tag];
    enterpriseOnly?: boolean;
    release: StabilityRelease & DeprecationRelease;
};
