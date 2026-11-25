import { randomUUID } from "node:crypto";

import { buildBriefAndSelectConcepts } from "../concept-generator";
import { shouldGenerateAiMedia } from "../media-policy";
import type {
  AutopilotApprovalMode,
  ContentConcept,
  ContentGenerationRequest,
} from "../types";

export type AutopilotSlotPlanInput = {
  workspaceId: string;
  brandId: string;
  planId: string;
  platform: string;
  format?: string;
  objective: string;
  audience?: string | null;
  productOrService?: string | null;
  preferredAssetIds?: string[];
  approvedAssetCount?: number;
  websiteAssetCount?: number;
  aiMediaAllowed?: boolean;
  recentTopics?: string[];
  recentHooks?: string[];
  approvalMode?: AutopilotApprovalMode;
  contentPillar?: string;
};

export type AutopilotSlotPlan = {
  request: ContentGenerationRequest;
  selected: ContentConcept;
  considered: ContentConcept[];
  selectionReason: string;
  approvalRequired: boolean;
  deferredAiMedia: boolean;
  whyThisPost: string;
};

/**
 * Autopilot strategy per weekly slot:
 * generate three lightweight concepts, score, render only the winner.
 * AI media only when the winner requires it and policy allows.
 */
export function planAutopilotSlotConcepts(
  input: AutopilotSlotPlanInput,
): AutopilotSlotPlan {
  const now = new Date().toISOString();
  const requestId = randomUUID();
  const selection = buildBriefAndSelectConcepts({
    requestId,
    mode: "AUTOPILOT",
    brandId: input.brandId,
    platform: input.platform,
    format: input.format ?? "IMAGE",
    objective: input.objective,
    prompt: [
      input.objective,
      input.contentPillar ? `Weekly pillar: ${input.contentPillar}` : "",
      input.productOrService ? `Feature: ${input.productOrService}` : "",
    ]
      .filter(Boolean)
      .join(". "),
    audience: input.audience,
    productOrService: input.productOrService,
    preferredAssetIds: input.preferredAssetIds,
    approvedAssetCount: input.approvedAssetCount,
    websiteAssetCount: input.websiteAssetCount,
    aiMediaAllowed: input.aiMediaAllowed ?? false,
    conceptCount: 3,
    recentTopics: input.recentTopics,
    recentHooks: input.recentHooks,
  });

  const approvalMode = input.approvalMode ?? "ALWAYS_REQUIRE_APPROVAL";
  const approvalRequired =
    approvalMode === "ALWAYS_REQUIRE_APPROVAL" ||
    (approvalMode === "APPROVE_NEW_PATTERNS" &&
      selection.selected.mediaStrategy === "AI_GENERATED");

  const whyThisPost = [
    "BrandForge considered three concepts for this slot",
    `and selected “${selection.selected.title}”`,
    `because ${selection.selectionReason.toLowerCase()}`,
  ].join(" ");

  return {
    request: {
      id: requestId,
      workspaceId: input.workspaceId,
      brandId: input.brandId,
      mode: "AUTOPILOT",
      platform: input.platform,
      format: input.format ?? "IMAGE",
      objective: input.objective,
      requestedConceptCount: 3,
      requestedRenderCount: 1,
      approvalRequired,
      status: "READY",
      createdAt: now,
      updatedAt: now,
    },
    selected: selection.selected,
    considered: selection.concepts,
    selectionReason: selection.selectionReason,
    approvalRequired,
    deferredAiMedia: true,
    whyThisPost,
  };
}

export function autopilotShouldRenderAiMedia(input: {
  selected: ContentConcept;
  aiMediaAllowed: boolean;
  creditsAvailable: boolean;
}) {
  return shouldGenerateAiMedia({
    mediaStrategy: input.selected.mediaStrategy,
    conceptSelected: true,
    aiMediaAllowed: input.aiMediaAllowed,
    creditsAvailable: input.creditsAvailable,
  });
}
