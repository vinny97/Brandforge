import type { MediaStrategy } from "./types";

/**
 * Shared media priority for Manual, Autopilot and Campaign modes.
 * AI-generated media is never the default.
 */
export const MEDIA_STRATEGY_PRIORITY: MediaStrategy[] = [
  "CUSTOMER_ASSET",
  "WEBSITE_ASSET",
  "TEMPLATE",
  "STOCK",
  "AI_GENERATED",
  "TYPOGRAPHY_ONLY",
];

export function resolveAllowedMediaStrategies(input: {
  approvedAssetCount: number;
  websiteAssetCount: number;
  aiMediaAllowed: boolean;
  typographyAllowed?: boolean;
}): MediaStrategy[] {
  const allowed: MediaStrategy[] = [];
  if (input.approvedAssetCount > 0) allowed.push("CUSTOMER_ASSET");
  if (input.websiteAssetCount > 0) allowed.push("WEBSITE_ASSET");
  allowed.push("TEMPLATE");
  if (input.typographyAllowed !== false) allowed.push("TYPOGRAPHY_ONLY");
  allowed.push("STOCK");
  if (input.aiMediaAllowed) allowed.push("AI_GENERATED");
  return allowed;
}

export function shouldGenerateAiMedia(input: {
  mediaStrategy: MediaStrategy;
  conceptSelected: boolean;
  customerSelected?: boolean;
  aiMediaAllowed: boolean;
  creditsAvailable: boolean;
}): boolean {
  if (!input.conceptSelected && !input.customerSelected) return false;
  if (input.mediaStrategy !== "AI_GENERATED") return false;
  if (!input.aiMediaAllowed) return false;
  if (!input.creditsAvailable) return false;
  return true;
}

export function costClassForMediaStrategy(
  strategy: MediaStrategy,
): "LOW" | "MEDIUM" | "HIGH" {
  if (strategy === "AI_GENERATED") return "HIGH";
  if (strategy === "STOCK") return "MEDIUM";
  return "LOW";
}

export function customerLabelForMediaStrategy(strategy: MediaStrategy) {
  switch (strategy) {
    case "CUSTOMER_ASSET":
      return "Uses your assets";
    case "WEBSITE_ASSET":
      return "Uses website media";
    case "TEMPLATE":
      return "Template-based";
    case "TYPOGRAPHY_ONLY":
      return "Typography-led";
    case "STOCK":
      return "Licensed stock";
    case "AI_GENERATED":
      return "Creative option";
    default:
      return "Recommended";
  }
}
