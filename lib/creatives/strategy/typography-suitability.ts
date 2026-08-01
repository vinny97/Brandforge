import type { EvidenceRequirement } from "./evidence-policy";
import type { ContentGoal } from "./types";

export type CreativeFallbackReason =
  | "preferred_asset_unavailable"
  | "evidence_source_unavailable"
  | "screenshot_unavailable"
  | "website_capture_unavailable"
  | "ai_visual_disabled"
  | "ai_provider_failure"
  | "structured_format_selected"
  | "intentional_typography_selected"
  | "user_input_required";

export type RecentCreativeHistory = {
  totalCreatives: number;
  typographyCreatives: number;
};

export type TypographySuitabilityResult = {
  suitable: boolean;
  reason:
    | "short_opinion_or_statement"
    | "announcement"
    | "verified_statistic"
    | "transitional_slide"
    | "copy_too_long"
    | "evidence_visual_required"
    | "message_requires_demonstration"
    | "recent_typography_limit_reached"
    | "message_type_not_suitable";
  requiresApproval: boolean;
};

const suitableMessage =
  /\b(opinion|founder statement|quote|announcement|provocative hook|meme|transition|short statistic)\b/i;
const demonstrationMessage =
  /\b(product demonstration|feature walkthrough|customer proof|location promotion|physical product|before.?and.?after|screenshot|complex education)\b/i;

export function isTypographyStrategicallySuitable(input: {
  goal: ContentGoal;
  platform: "INSTAGRAM" | "FACEBOOK" | "TIKTOK" | "LINKEDIN" | "X";
  messageType: string;
  copyLength: number;
  evidenceRequirements: EvidenceRequirement[];
  recentCreativeHistory: RecentCreativeHistory;
}): TypographySuitabilityResult {
  if (input.copyLength > 180)
    return {
      suitable: false,
      reason: "copy_too_long",
      requiresApproval: false,
    };
  if (
    demonstrationMessage.test(input.messageType) ||
    input.goal === "demonstrate"
  )
    return {
      suitable: false,
      reason: "message_requires_demonstration",
      requiresApproval: false,
    };
  if (
    input.evidenceRequirements.some((requirement) => requirement !== "none") &&
    !/verified (quote|statistic)/i.test(input.messageType)
  )
    return {
      suitable: false,
      reason: "evidence_visual_required",
      requiresApproval: true,
    };
  if (
    input.recentCreativeHistory.totalCreatives >= 3 &&
    input.recentCreativeHistory.typographyCreatives /
      input.recentCreativeHistory.totalCreatives >=
      0.34
  )
    return {
      suitable: false,
      reason: "recent_typography_limit_reached",
      requiresApproval: false,
    };
  if (/verified short statistic/i.test(input.messageType))
    return {
      suitable: true,
      reason: "verified_statistic",
      requiresApproval: true,
    };
  if (/transition/i.test(input.messageType))
    return {
      suitable: true,
      reason: "transitional_slide",
      requiresApproval: false,
    };
  if (input.goal === "announce" && input.copyLength <= 120)
    return {
      suitable: true,
      reason: "announcement",
      requiresApproval: false,
    };
  if (suitableMessage.test(input.messageType) && input.copyLength <= 140)
    return {
      suitable: true,
      reason: "short_opinion_or_statement",
      requiresApproval: /founder|opinion|quote/i.test(input.messageType),
    };
  return {
    suitable: false,
    reason: "message_type_not_suitable",
    requiresApproval: false,
  };
}
