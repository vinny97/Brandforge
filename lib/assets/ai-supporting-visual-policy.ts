export const AI_SUPPORTING_VISUAL_CATEGORIES = [
  "ABSTRACT_EDITORIAL",
  "SEASONAL_ILLUSTRATION",
  "SYMBOLIC_CONCEPT",
  "TEXTURE",
] as const;
export type AiSupportingVisualCategory = (typeof AI_SUPPORTING_VISUAL_CATEGORIES)[number];

export const AI_SUPPORTING_VISUAL_BLOCKED_CATEGORIES = [
  "REAL_PRODUCT",
  "PREMISES",
  "STAFF",
  "CUSTOMER",
  "TESTIMONIAL_SUBJECT",
  "CUSTOMER_RESULT",
  "BEFORE_AFTER_OUTCOME",
] as const;
export type AiSupportingVisualBlockedCategory = (typeof AI_SUPPORTING_VISUAL_BLOCKED_CATEGORIES)[number];

export type AiSupportingVisualRequest = {
  category: AiSupportingVisualCategory | AiSupportingVisualBlockedCategory;
  userConfirmed: boolean;
  promptIntent: string;
};

export type AiSupportingVisualPolicyResult =
  | { allowed: true; prompt: string; approvalStatus: "PENDING"; creditAction: "IMAGE_GENERATION" }
  | { allowed: false; code: "CONFIRMATION_REQUIRED" | "UNSAFE_CATEGORY" | "INVALID_INTENT"; message: string };

export function evaluateAiSupportingVisualRequest(
  request: AiSupportingVisualRequest,
): AiSupportingVisualPolicyResult {
  if (!request.userConfirmed)
    return { allowed: false, code: "CONFIRMATION_REQUIRED", message: "Confirm that this will be an illustrative supporting visual before generation." };
  if (!(AI_SUPPORTING_VISUAL_CATEGORIES as readonly string[]).includes(request.category))
    return { allowed: false, code: "UNSAFE_CATEGORY", message: "AI may not depict a business's real product, premises, people, results, or testimonial subject." };
  if (request.promptIntent.trim().length < 3)
    return { allowed: false, code: "INVALID_INTENT", message: "Describe the supporting concept to generate." };
  return {
    allowed: true,
    approvalStatus: "PENDING",
    creditAction: "IMAGE_GENERATION",
    prompt: [
      "Create an abstract, clearly illustrative supporting visual for a social design.",
      `Safe category: ${request.category}.`,
      `Concept: ${request.promptIntent.trim()}.`,
      "Do not depict a real product, premises, staff member, customer, testimonial subject, before-and-after result, logo, text, price, or watermark.",
    ].join(" "),
  };
}

export function aiSupportingVisualProvenance(input: {
  category: AiSupportingVisualCategory;
  provider: string;
  model: string;
  promptHash: string;
}) {
  return {
    sourceType: "AI_GENERATED" as const,
    provenance: "AI_SUPPORTING_VISUAL" as const,
    category: input.category,
    provider: input.provider,
    model: input.model,
    promptHash: input.promptHash,
    approvalRequired: true,
    mayRepresentRealBusiness: false,
  };
}
