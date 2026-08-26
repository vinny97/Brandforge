import type { WeeklyContentDirection } from "@/lib/content/weekly-content-strategist";

/** The only presentation routes intended for the V1 social feed. */
export const V1_CREATIVE_ROUTES = [
  "PHOTO_ONLY",
  "MINIMAL_BRANDED_PHOTO",
  "SIMPLE_STRUCTURED_GRAPHIC",
  "AI_CREATIVE",
] as const;
export type V1CreativeRoute = (typeof V1_CREATIVE_ROUTES)[number];

export type V1RouteInput = {
  direction: WeeklyContentDirection;
  hasStrongCustomerAsset: boolean;
  hasVerifiedOffer?: boolean;
  hasVerifiedProof?: boolean;
  hasImejisLayout: boolean;
  /** AI is opt-in and may only illustrate an evidence-free concept. */
  aiCreativeEnabled?: boolean;
  aiVisualIsDecorativeOnly?: boolean;
};

export type V1RouteDecision = {
  route: V1CreativeRoute;
  requiresCustomerAsset: boolean;
  requiresVerifiedEvidence: boolean;
  requiresImejisLayout: boolean;
  aiAllowed: boolean;
  reason: string;
  fallbackRoute: Exclude<V1CreativeRoute, "AI_CREATIVE">;
};

/**
 * Resolve the presentation route before rendering. It is deliberately
 * conservative: proof, offers, products and people are never fabricated by AI.
 */
export function resolveV1CreativeRoute(input: V1RouteInput): V1RouteDecision {
  const pillar = input.direction.pillar;
  const isProof = pillar === "PROVE";
  const isPromotion = pillar === "PROMOTE";

  if (isProof) {
    if (input.hasStrongCustomerAsset && input.hasVerifiedProof) {
      return {
        route: "MINIMAL_BRANDED_PHOTO",
        requiresCustomerAsset: true,
        requiresVerifiedEvidence: true,
        requiresImejisLayout: false,
        aiAllowed: false,
        reason:
          "Verified proof must preserve its real source asset and exact text.",
        fallbackRoute: "SIMPLE_STRUCTURED_GRAPHIC",
      };
    }
    return {
      route: "SIMPLE_STRUCTURED_GRAPHIC",
      requiresCustomerAsset: false,
      requiresVerifiedEvidence: true,
      requiresImejisLayout: true,
      aiAllowed: false,
      reason:
        "Proof is rendered only as deterministic text from verified evidence.",
      fallbackRoute: "SIMPLE_STRUCTURED_GRAPHIC",
    };
  }

  if (isPromotion) {
    if (input.hasStrongCustomerAsset && input.hasVerifiedOffer) {
      return {
        route: "MINIMAL_BRANDED_PHOTO",
        requiresCustomerAsset: true,
        requiresVerifiedEvidence: true,
        requiresImejisLayout: false,
        aiAllowed: false,
        reason:
          "A factual offer works best with the real product or service asset.",
        fallbackRoute: "SIMPLE_STRUCTURED_GRAPHIC",
      };
    }
    return {
      route: "SIMPLE_STRUCTURED_GRAPHIC",
      requiresCustomerAsset: false,
      requiresVerifiedEvidence: true,
      requiresImejisLayout: true,
      aiAllowed: false,
      reason: "Offers must use deterministic copy and verified offer details.",
      fallbackRoute: "SIMPLE_STRUCTURED_GRAPHIC",
    };
  }

  if (
    input.hasStrongCustomerAsset &&
    (pillar === "SHOW" || pillar === "PERSONALISE")
  ) {
    return {
      route: pillar === "SHOW" ? "PHOTO_ONLY" : "MINIMAL_BRANDED_PHOTO",
      requiresCustomerAsset: true,
      requiresVerifiedEvidence: false,
      requiresImejisLayout: false,
      aiAllowed: false,
      reason: "A strong customer asset should remain the main visual.",
      fallbackRoute: "SIMPLE_STRUCTURED_GRAPHIC",
    };
  }

  if (
    input.aiCreativeEnabled &&
    input.aiVisualIsDecorativeOnly &&
    (pillar === "EDUCATE" || pillar === "ENGAGE")
  ) {
    return {
      route: "AI_CREATIVE",
      requiresCustomerAsset: false,
      requiresVerifiedEvidence: false,
      requiresImejisLayout: false,
      aiAllowed: true,
      reason:
        "AI may add an original, decorative visual to an evidence-free concept.",
      fallbackRoute: "SIMPLE_STRUCTURED_GRAPHIC",
    };
  }

  return {
    route: "SIMPLE_STRUCTURED_GRAPHIC",
    requiresCustomerAsset: false,
    requiresVerifiedEvidence: false,
    requiresImejisLayout: true,
    aiAllowed: false,
    reason:
      "Use a deterministic structured graphic for clear, factual communication.",
    fallbackRoute: "SIMPLE_STRUCTURED_GRAPHIC",
  };
}
