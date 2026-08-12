import type { CreativeTemplateDefinition } from "./contract";
import { promotionalAdTemplateDefinitions } from "./final-approved/promotional-ad/template-definitions";
import { organicSocialTemplateDefinitions } from "./final-approved/organic-social/template-definitions";

/**
 * This is intentionally empty until templates complete DRAFT → QA → APPROVED.
 * Do not import draft definitions here: this is the only production catalogue.
 */
export const productionTemplateDefinitions: CreativeTemplateDefinition[] = [
  ...promotionalAdTemplateDefinitions,
  ...organicSocialTemplateDefinitions,
];
