import type { CreativePresentationStrategy } from "@/lib/templates/presentation-strategy";

export type AiAssetPolicy =
  | "FORBIDDEN"
  | "SUPPORTING_ONLY"
  | "ALLOWED"
  | "PREFERRED";

export type CreativeRouteInput = {
  businessType: string;
  contentPurpose: string;
  marketingGoal: string;
  creativeContext?: "ORGANIC_SOCIAL" | "PROMOTIONAL_SOCIAL" | "PAID_AD";
  availableAssetTypes: string[];
  evidenceRequirements?: string[];
  hasPromotionEvidence?: boolean;
  hasVerifiedBeforeAfter?: boolean;
  allowsAi?: boolean;
  hasEligibleReference?: boolean;
  recentStrategies?: CreativePresentationStrategy[];
};

export type CreativeRoute = {
  presentationStrategy: CreativePresentationStrategy;
  requiresTemplate: boolean;
  requiresRealAsset: boolean;
  requiresReference: boolean;
  aiAssetPolicy: AiAssetPolicy;
  reason: string;
  confidence: number;
};

const proofPattern = /before.?after|testimonial|result|statistic|dashboard|screenshot|staff|premises/i;
const productPattern = /product|menu|food|drink|venue|service|treatment|feature/i;
const educationalPattern = /education|tip|guide|explainer|process|checklist|awareness/i;

function route(input: Omit<CreativeRoute, "reason" | "confidence"> & { reason: string; confidence: number }) {
  return input;
}

/**
 * Decides presentation before a provider is selected. It deliberately favours
 * verifiable customer assets and treats reference AI as a restricted art-direction route.
 */
export function resolveCreativeRoute(input: CreativeRouteInput): CreativeRoute {
  const evidence = input.evidenceRequirements?.join(" ") ?? "";
  const hasProofRequirement = proofPattern.test(evidence);
  const assets = input.availableAssetTypes.join(" ").toLowerCase();
  const hasRealAsset = productPattern.test(assets);
  const hasScreenshot = /screenshot|dashboard|interface/.test(assets);
  const purpose = `${input.contentPurpose} ${input.marketingGoal}`;
  const aiAllowed = input.allowsAi !== false;

  if (input.hasVerifiedBeforeAfter || /before.?after/i.test(purpose))
    return route({
      presentationStrategy: "BEFORE_AFTER",
      requiresTemplate: true,
      requiresRealAsset: true,
      requiresReference: false,
      aiAssetPolicy: "FORBIDDEN",
      reason: "Verified before-and-after content must preserve the real evidence.",
      confidence: input.hasVerifiedBeforeAfter ? 0.98 : 0.82,
    });

  if (hasProofRequirement)
    return route({
      presentationStrategy: hasRealAsset ? "MINIMAL_BRANDED_PHOTO" : "TYPOGRAPHY_TEMPLATE",
      requiresTemplate: !hasRealAsset,
      requiresRealAsset: hasRealAsset,
      requiresReference: false,
      aiAssetPolicy: "FORBIDDEN",
      reason: "This post depends on verifiable evidence, so AI may not depict the proof.",
      confidence: 0.91,
    });

  if (input.creativeContext === "PAID_AD" || input.hasPromotionEvidence)
    return route({
      presentationStrategy: "PROMOTIONAL_TEMPLATE",
      requiresTemplate: true,
      requiresRealAsset: hasRealAsset,
      requiresReference: false,
      aiAssetPolicy: hasRealAsset ? "SUPPORTING_ONLY" : "ALLOWED",
      reason: "Approved promotional claims need deterministic text and offer treatment.",
      confidence: 0.9,
    });

  if (hasScreenshot)
    return route({
      presentationStrategy: "ORGANIC_TEMPLATE",
      requiresTemplate: true,
      requiresRealAsset: true,
      requiresReference: false,
      aiAssetPolicy: "FORBIDDEN",
      reason: "A real interface screenshot is stronger than an invented product UI.",
      confidence: 0.93,
    });

  if (hasRealAsset && productPattern.test(purpose))
    return route({
      presentationStrategy: "MINIMAL_BRANDED_PHOTO",
      requiresTemplate: false,
      requiresRealAsset: true,
      requiresReference: false,
      aiAssetPolicy: "SUPPORTING_ONLY",
      reason: "A relevant customer asset is available and should remain the focal point.",
      confidence: 0.9,
    });

  if (aiAllowed && input.hasEligibleReference && educationalPattern.test(purpose))
    return route({
      presentationStrategy: "AI_REFERENCE_CREATIVE",
      requiresTemplate: false,
      requiresRealAsset: false,
      requiresReference: true,
      aiAssetPolicy: "ALLOWED",
      reason: "An original, non-evidentiary educational visual can use approved reference art direction.",
      confidence: 0.76,
    });

  if (aiAllowed && input.hasEligibleReference)
    return route({
      presentationStrategy: "AI_REFERENCE_CREATIVE",
      requiresTemplate: false,
      requiresRealAsset: false,
      requiresReference: true,
      aiAssetPolicy: "ALLOWED",
      reason: "No stronger evidence-led route is available; use reference AI with deterministic copy overlay.",
      confidence: 0.65,
    });

  return route({
    presentationStrategy: educationalPattern.test(purpose) ? "TYPOGRAPHY_TEMPLATE" : "ORGANIC_TEMPLATE",
    requiresTemplate: true,
    requiresRealAsset: false,
    requiresReference: false,
    aiAssetPolicy: aiAllowed ? "SUPPORTING_ONLY" : "FORBIDDEN",
    reason: "Use a deterministic, evidence-safe template fallback.",
    confidence: 0.72,
  });
}
