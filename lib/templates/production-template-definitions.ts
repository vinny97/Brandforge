import type { CreativeTemplateDefinition } from "./contract";
import { internalTemplateDefinitions } from "./internal-template-definitions";
import { pilotTemplateDefinitions } from "./pilot-template-definitions";

/**
 * The complete renderer-backed release set. Draft definitions become available
 * only through `qualifiedDefinitions`, which keeps qualification as the final
 * production gate rather than trusting the source status alone.
 */
export const productionTemplateDefinitions: CreativeTemplateDefinition[] = [
  ...internalTemplateDefinitions,
  ...pilotTemplateDefinitions,
];
