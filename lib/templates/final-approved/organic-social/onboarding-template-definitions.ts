import type { CreativeTemplateDefinition } from "../../contract";
import { internalTemplateDefinitions } from "../../internal-template-definitions";

/**
 * Small, generic onboarding catalogue. These definitions use renderer families
 * that already have deterministic Sharp/SVG implementations. They are kept
 * separate from the legacy template library so onboarding does not silently
 * promote the older eighteen templates.
 */
function approvedOnboardingTemplate(
  sourceId: string,
  id: string,
  name: string,
  overrides: Partial<CreativeTemplateDefinition> = {},
): CreativeTemplateDefinition {
  const source = internalTemplateDefinitions.find(
    (definition) => definition.id === sourceId,
  );
  if (!source)
    throw new Error(`Missing onboarding template source ${sourceId}`);
  return {
    ...source,
    ...overrides,
    id,
    name,
    version: 1,
    layout: {
      ...source.layout,
      definitionPath:
        "lib/templates/final-approved/organic-social/onboarding-template-definitions.ts",
    },
    tags: ["provider:internal", "onboarding", id, "qa-fixtures-passed"],
    status: "APPROVED",
  };
}

export const onboardingTemplateDefinitions: CreativeTemplateDefinition[] = [
  approvedOnboardingTemplate(
    "soft-gradient",
    "editorial-text-01",
    "Editorial text",
    {
      metadata: {
        ...internalTemplateDefinitions.find(
          (item) => item.id === "soft-gradient",
        )!.metadata,
        family: "EDITORIAL_TEXT",
        purposes: ["educational", "announcement", "benefit"],
        creativeContext: "ORGANIC_SOCIAL",
        organicSocialSuitabilityScore: 0.9,
        feedNaturalnessScore: 0.94,
      },
    },
  ),
  approvedOnboardingTemplate(
    "numbered-guide",
    "checklist-clean-01",
    "Checklist clean",
    {
      metadata: {
        ...internalTemplateDefinitions.find(
          (item) => item.id === "numbered-guide",
        )!.metadata,
        family: "CHECKLIST_CLEAN",
        purposes: ["checklist", "educational", "benefit"],
        creativeContext: "ORGANIC_SOCIAL",
        organicSocialSuitabilityScore: 0.92,
        feedNaturalnessScore: 0.93,
      },
    },
  ),
  approvedOnboardingTemplate(
    "layered-cards",
    "process-steps-01",
    "Process steps",
    {
      metadata: {
        ...internalTemplateDefinitions.find(
          (item) => item.id === "layered-cards",
        )!.metadata,
        family: "PROCESS_STEPS",
        purposes: ["process", "how_to", "educational"],
        creativeContext: "ORGANIC_SOCIAL",
        organicSocialSuitabilityScore: 0.91,
        feedNaturalnessScore: 0.92,
      },
    },
  ),
  approvedOnboardingTemplate(
    "editorial-split",
    "photo-headline-01",
    "Photo headline",
    {
      metadata: {
        ...internalTemplateDefinitions.find(
          (item) => item.id === "editorial-split",
        )!.metadata,
        family: "PHOTO_HEADLINE",
        purposes: ["product_showcase", "benefit", "feature_spotlight"],
        creativeContext: "ORGANIC_SOCIAL",
        organicSocialSuitabilityScore: 0.88,
        feedNaturalnessScore: 0.9,
      },
    },
  ),
  approvedOnboardingTemplate(
    "product-stage",
    "screenshot-feature-01",
    "Screenshot feature",
    {
      metadata: {
        ...internalTemplateDefinitions.find(
          (item) => item.id === "product-stage",
        )!.metadata,
        family: "SCREENSHOT_FEATURE",
        purposes: ["feature_spotlight", "product_showcase", "benefit"],
        creativeContext: "ORGANIC_SOCIAL",
        organicSocialSuitabilityScore: 0.86,
        feedNaturalnessScore: 0.88,
      },
      capabilities: {
        ...internalTemplateDefinitions.find(
          (item) => item.id === "product-stage",
        )!.capabilities,
        supportedCreativeFormats: ["product_screenshot", "asset_led"],
        supportsScreenshot: true,
        supportsAiSupportingVisual: false,
      },
    },
  ),
  approvedOnboardingTemplate(
    "editorial-split",
    "comparison-split-01",
    "Comparison split",
    {
      metadata: {
        ...internalTemplateDefinitions.find(
          (item) => item.id === "editorial-split",
        )!.metadata,
        family: "COMPARISON_SPLIT",
        purposes: ["comparison", "benefit", "educational"],
        creativeContext: "ORGANIC_SOCIAL",
        organicSocialSuitabilityScore: 0.84,
        feedNaturalnessScore: 0.86,
      },
      capabilities: {
        ...internalTemplateDefinitions.find(
          (item) => item.id === "editorial-split",
        )!.capabilities,
        supportedCreativeFormats: ["comparison"],
        supportsAiSupportingVisual: false,
      },
    },
  ),
];
