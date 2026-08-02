import type { BusinessClassification } from "@/lib/content-intelligence/types";
import type { OpportunityCategory } from "./types";

const relevantCategories: Record<string, OpportunityCategory[]> = {
  saas: ["PRODUCT", "SERVICE", "ANNOUNCEMENT", "PROMOTION", "GENERAL"],
  ecommerce: ["PRODUCT", "PROMOTION", "SEASONAL", "HOLIDAY", "ANNOUNCEMENT"],
  local_service: ["SERVICE", "LOCAL", "EVENT", "WEATHER", "SEASONAL"],
  professional_service: ["SERVICE", "GENERAL", "ANNOUNCEMENT", "EVENT"],
  hospitality: ["PRODUCT", "SERVICE", "LOCAL", "EVENT", "WEATHER", "SEASONAL"],
  health_wellness: ["SERVICE", "LOCAL", "SEASONAL", "EVENT", "GENERAL"],
  agency: ["SERVICE", "ANNOUNCEMENT", "EVENT", "GENERAL"],
  creator: ["ANNOUNCEMENT", "EVENT", "PROMOTION", "GENERAL"],
  retail: ["PRODUCT", "PROMOTION", "SEASONAL", "HOLIDAY", "LOCAL"],
  marketplace: ["PRODUCT", "SERVICE", "PROMOTION", "ANNOUNCEMENT"],
  subscription: ["PRODUCT", "SERVICE", "PROMOTION", "ANNOUNCEMENT"],
  other: ["PRODUCT", "SERVICE", "EVENT", "ANNOUNCEMENT", "GENERAL"],
};

export function businessModelFit(input: {
  category: OpportunityCategory;
  classification?: Pick<
    BusinessClassification,
    "businessModel" | "businessModelConfidence" | "customerConfirmed"
  > | null;
}) {
  const classification = input.classification;
  if (!classification) return null;
  if (
    !relevantCategories[classification.businessModel]?.includes(input.category)
  )
    return null;
  const confidence = classification.customerConfirmed
    ? 1
    : Math.max(0, Math.min(1, classification.businessModelConfidence));
  return {
    points: Math.max(4, Math.round(12 * confidence)),
    evidence: {
      businessModel: classification.businessModel,
      customerConfirmed: classification.customerConfirmed,
      confidence,
    },
  };
}
