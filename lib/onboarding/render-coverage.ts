import type { CreativeFormat } from "@/lib/creatives/strategy/types";
import { productionTemplateDefinitions } from "@/lib/templates/production-template-definitions";
import type { CreativeTemplateDefinition } from "@/lib/templates/contract";
import {
  qualifiedDefinitions,
  qualifyTemplateDefinitions,
} from "@/lib/templates/qualification";

export type OnboardingPresentationStrategy = Extract<
  CreativeFormat,
  | "asset_led"
  | "product_screenshot"
  | "before_after"
  | "process"
  | "checklist"
  | "comparison"
  | "typography"
>;

export type OnboardingAiAssetPolicy = "NEVER" | "SUPPORTING_ONLY_IF_ALLOWED";

export type OnboardingRenderCoverage = {
  strategy: OnboardingPresentationStrategy;
  requiredAssets: string[];
  optionalAssets: string[];
  requiresRealAsset: boolean;
  aiAssetPolicy: OnboardingAiAssetPolicy;
  eligibleTemplateFamilies: string[];
  currentApprovedInternalTemplates: string[];
  currentlyQualifiedRendrKitTemplates: string[];
  missingAssetFallbackPresentationStrategy: OnboardingPresentationStrategy;
  safeFallbackPresentationStrategy: OnboardingPresentationStrategy;
};

// These are the fifteen RendrKit records that reached QUALIFIED_FOR_QA in the
// last sync. They are deliberately reported here for planning visibility only;
// none is production-eligible until it is explicitly approved after visual QA.
const qualifiedRendrKitByStrategy: Record<
  OnboardingPresentationStrategy,
  string[]
> = {
  asset_led: [
    "photo-top",
    "product-showcase",
    "dish-spotlight",
    "split-modern",
  ],
  product_screenshot: ["app-screenshot"],
  before_after: ["split-reverse", "split-modern"],
  process: ["instagram-carousel", "blog-post-cover", "recipe-card"],
  checklist: ["recipe-card", "event-poster", "blog-post-cover"],
  comparison: ["split-reverse", "split-modern", "magazine-cover"],
  typography: [
    "magazine-cover",
    "event-poster",
    "blog-post-cover",
    "dark-overlay",
    "video-thumbnail",
  ],
};

const coverageDefinitions: Record<
  OnboardingPresentationStrategy,
  Omit<
    OnboardingRenderCoverage,
    | "strategy"
    | "currentApprovedInternalTemplates"
    | "currentlyQualifiedRendrKitTemplates"
  >
> = {
  typography: {
    requiredAssets: [],
    optionalAssets: ["logo"],
    requiresRealAsset: false,
    aiAssetPolicy: "NEVER",
    eligibleTemplateFamilies: ["EDITORIAL_TEXT"],
    missingAssetFallbackPresentationStrategy: "typography",
    safeFallbackPresentationStrategy: "typography",
  },
  checklist: {
    requiredAssets: [],
    optionalAssets: ["logo"],
    requiresRealAsset: false,
    aiAssetPolicy: "NEVER",
    eligibleTemplateFamilies: ["CHECKLIST_CLEAN"],
    missingAssetFallbackPresentationStrategy: "checklist",
    safeFallbackPresentationStrategy: "typography",
  },
  process: {
    requiredAssets: [],
    optionalAssets: ["service_image", "person_image", "logo"],
    requiresRealAsset: false,
    aiAssetPolicy: "NEVER",
    eligibleTemplateFamilies: ["PROCESS_STEPS"],
    missingAssetFallbackPresentationStrategy: "process",
    safeFallbackPresentationStrategy: "typography",
  },
  asset_led: {
    requiredAssets: ["hero_image"],
    optionalAssets: ["product_image", "service_image", "logo"],
    requiresRealAsset: true,
    aiAssetPolicy: "NEVER",
    eligibleTemplateFamilies: ["PHOTO_HEADLINE"],
    missingAssetFallbackPresentationStrategy: "typography",
    safeFallbackPresentationStrategy: "asset_led",
  },
  product_screenshot: {
    requiredAssets: ["app_screenshot"],
    optionalAssets: ["logo"],
    requiresRealAsset: true,
    aiAssetPolicy: "NEVER",
    eligibleTemplateFamilies: ["SCREENSHOT_FEATURE"],
    missingAssetFallbackPresentationStrategy: "process",
    safeFallbackPresentationStrategy: "asset_led",
  },
  comparison: {
    requiredAssets: [],
    optionalAssets: ["hero_image"],
    requiresRealAsset: false,
    aiAssetPolicy: "NEVER",
    eligibleTemplateFamilies: ["COMPARISON_SPLIT"],
    missingAssetFallbackPresentationStrategy: "comparison",
    safeFallbackPresentationStrategy: "process",
  },
  before_after: {
    requiredAssets: ["before_image", "after_image"],
    optionalAssets: ["product_image", "logo"],
    requiresRealAsset: true,
    aiAssetPolicy: "NEVER",
    eligibleTemplateFamilies: ["BEFORE_AFTER_PROOF"],
    missingAssetFallbackPresentationStrategy: "process",
    safeFallbackPresentationStrategy: "process",
  },
};

const onboardingStrategyOrder: OnboardingPresentationStrategy[] = [
  "asset_led",
  "product_screenshot",
  "before_after",
  "process",
  "checklist",
  "comparison",
  "typography",
];

function approvedInternalTemplates() {
  return qualifiedDefinitions(
    productionTemplateDefinitions,
    qualifyTemplateDefinitions(productionTemplateDefinitions),
  );
}

export function getOnboardingRenderCoverage(): OnboardingRenderCoverage[] {
  const approved = approvedInternalTemplates();
  return onboardingStrategyOrder.map((strategy) => {
    const definition = coverageDefinitions[strategy];
    return {
      strategy,
      ...definition,
      currentApprovedInternalTemplates: approved
        .filter((template) =>
          definition.eligibleTemplateFamilies.includes(
            template.metadata.family,
          ),
        )
        .map((template) => template.id),
      // Qualified-for-QA is not production-safe. The resolver never reads
      // these IDs as selectable templates until a separate approval promotes
      // them into the production registry.
      currentlyQualifiedRendrKitTemplates:
        qualifiedRendrKitByStrategy[strategy],
    };
  });
}

export type OnboardingRenderPath = {
  requestedStrategy: OnboardingPresentationStrategy;
  resolvedStrategy: OnboardingPresentationStrategy;
  route: "INTERNAL_TEMPLATE" | "PHOTO_ONLY" | "STRUCTURED_RENDER";
  templateId?: string;
  fallbackReason?:
    | "MISSING_REQUIRED_REAL_ASSET"
    | "NO_APPROVED_COMPATIBLE_TEMPLATE"
    | "NONE";
};

export function resolveOnboardingRenderPath(input: {
  strategy: OnboardingPresentationStrategy;
  hasRequiredAssets: boolean;
  templates?: readonly CreativeTemplateDefinition[];
}): OnboardingRenderPath {
  const coverage = coverageDefinitions[input.strategy];
  const definitions = input.templates ?? productionTemplateDefinitions;
  const templates = qualifiedDefinitions(
    definitions,
    qualifyTemplateDefinitions(definitions),
  );
  const compatible = templates.find(
    (template) =>
      coverage.eligibleTemplateFamilies.includes(template.metadata.family) &&
      template.capabilities.supportedCreativeFormats.includes(input.strategy),
  );
  if (coverage.requiresRealAsset && !input.hasRequiredAssets) {
    const fallback = coverage.missingAssetFallbackPresentationStrategy;
    return {
      requestedStrategy: input.strategy,
      resolvedStrategy: fallback,
      route: fallback === "asset_led" ? "PHOTO_ONLY" : "STRUCTURED_RENDER",
      fallbackReason: "MISSING_REQUIRED_REAL_ASSET",
    };
  }
  if (compatible)
    return {
      requestedStrategy: input.strategy,
      resolvedStrategy: input.strategy,
      route: "INTERNAL_TEMPLATE",
      templateId: compatible.id,
      fallbackReason: "NONE",
    };
  const fallback = coverage.safeFallbackPresentationStrategy;
  return {
    requestedStrategy: input.strategy,
    resolvedStrategy: fallback,
    route: fallback === "asset_led" ? "PHOTO_ONLY" : "STRUCTURED_RENDER",
    fallbackReason: "NO_APPROVED_COMPATIBLE_TEMPLATE",
  };
}

export function onboardingRenderCoverageMatrix() {
  return getOnboardingRenderCoverage();
}
