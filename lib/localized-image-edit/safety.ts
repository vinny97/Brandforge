import type { LocalizedImageEditSafety } from "./contracts";

const blocked = [
  /(?:add|create|invent).*(?:customer|client|testimonial|review)/i,
  /(?:add|create|invent).*(?:award|certificate|accreditation)/i,
  /(?:change|alter|edit).*(?:label|legal|before.?and.?after)/i,
  /(?:add|create|invent).*(?:product|service).*(?:sell|offer)/i,
  /(?:fabricate|fake).*(?:premises|work|person|evidence)/i,
];

const review = [
  /(?:person|face|skin|body|appearance)/i,
  /(?:product label|packaging text|price)/i,
];

export function classifyLocalizedImageEditSafety(
  instruction: string,
): LocalizedImageEditSafety {
  if (blocked.some((pattern) => pattern.test(instruction)))
    return {
      outcome: "BLOCKED_BUSINESS_EVIDENCE",
      code: "LOCALIZED_EDIT_BUSINESS_EVIDENCE_BLOCKED",
      message:
        "This edit could fabricate business evidence, so it cannot be applied.",
    };
  if (review.some((pattern) => pattern.test(instruction)))
    return {
      outcome: "REQUIRES_REVIEW",
      code: "LOCALIZED_EDIT_REVIEW_REQUIRED",
      message: "This edit needs stronger review before it can be submitted.",
    };
  return {
    outcome: "ALLOWED",
    code: "LOCALIZED_EDIT_SAFE",
    message: "This edit can be reviewed with the selected area only.",
  };
}
