import type { BusinessClassification } from "./types";

const autopilotBusinessTypeByModel: Record<string, string> = {
  saas: "SaaS",
  ecommerce: "Ecommerce",
  local_service: "Local Business",
  professional_service: "Consultant",
  hospitality: "Restaurant",
  health_wellness: "Healthcare",
  agency: "Agency",
  creator: "Creator",
  retail: "Local Business",
  marketplace: "Ecommerce",
  subscription: "SaaS",
  other: "Other",
};

export function suggestedAutopilotBusinessType(
  classification?: Pick<BusinessClassification, "businessModel"> | null,
) {
  return classification
    ? (autopilotBusinessTypeByModel[classification.businessModel] ?? "Other")
    : null;
}

/**
 * New or uncertain classifications stay review-first. A customer-confirmed
 * profile can still use their explicitly chosen publishing preference.
 */
export function adaptiveAutopilotApprovalPolicy(
  classification?: Pick<
    BusinessClassification,
    "customerConfirmed" | "businessModelConfidence"
  > | null,
) {
  if (!classification)
    return {
      requiresApproval: true,
      reason: "No confirmed business classification is available yet.",
    };
  if (!classification.customerConfirmed)
    return {
      requiresApproval: true,
      reason:
        "Confirm the business classification before enabling automatic publishing.",
    };
  if (classification.businessModelConfidence < 0.8)
    return {
      requiresApproval: true,
      reason:
        "The business classification needs a higher confidence before automatic publishing.",
    };
  return { requiresApproval: false, reason: null };
}
