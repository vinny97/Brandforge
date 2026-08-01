import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { scoreCreativeSource } from "./resolve-source";
import type {
  CreativeSourceCandidate,
  CreativeSourceResolution,
  SourceCandidateRejection,
} from "./types";

const importantRejectionReasons = new Set<SourceCandidateRejection["reason"]>([
  "evidence_requirement_not_met",
  "ai_visual_not_permitted",
  "policy_rejected",
]);

function auditCandidateLimit() {
  const parsed = Number.parseInt(
    process.env.CREATIVE_SOURCE_AUDIT_CANDIDATE_LIMIT ?? "5",
    10,
  );
  return Number.isFinite(parsed) ? Math.min(20, Math.max(1, parsed)) : 5;
}

function candidateKey(candidate: CreativeSourceCandidate) {
  return `${candidate.type}:${candidate.id ?? candidate.sourceUrl ?? "virtual"}`;
}

function scoreBreakdown(candidate: CreativeSourceCandidate) {
  return {
    relevance: candidate.relevance,
    quality: candidate.quality,
    formatFit: candidate.formatFit,
    aspectRatioFit: candidate.aspectRatioFit,
    evidenceFit: candidate.evidenceFit,
    freshness: candidate.freshness,
    brandFit: candidate.brandFit,
  };
}

export async function persistCreativeSourceResolution(input: {
  workspaceId: string;
  brandId: string;
  creativeStrategyId: string;
  resolution: CreativeSourceResolution;
  postId?: string;
  slideshowId?: string;
  slideshowSlideId?: string;
  selectedSourceId?: string | null;
  provider?: string;
  providerModel?: string;
  generationId?: string;
  metadata?: Record<string, unknown>;
  visualSettings?: {
    workspacePreference: string;
    slideshowOverride: string;
    effectivePreference: string;
    stockAllowed: boolean;
    aiAllowed: boolean;
    evidenceOverride: boolean;
  };
}) {
  const selected = input.resolution.selectedSources[0];
  const selectedKey = selected ? candidateKey(selected) : null;
  const rejectionByKey = new Map(
    input.resolution.rejectedCandidates.map((rejection) => [
      candidateKey(rejection.candidate),
      rejection,
    ]),
  );
  const retained = new Map<string, CreativeSourceCandidate>();
  if (selected) retained.set(candidateKey(selected), selected);
  for (const candidate of input.resolution.candidates
    .filter((candidate) => candidateKey(candidate) !== selectedKey)
    .slice(0, auditCandidateLimit()))
    retained.set(candidateKey(candidate), candidate);
  for (const rejection of input.resolution.rejectedCandidates)
    if (importantRejectionReasons.has(rejection.reason))
      retained.set(candidateKey(rejection.candidate), rejection.candidate);

  const rows = [...retained.entries()].map(([key, candidate]) => {
    const isSelected = key === selectedKey;
    const rejection = rejectionByKey.get(key);
    const isAi = candidate.type === "ai_supporting_visual";
    const recordsProvider = isAi || candidate.type === "licensed_stock";
    return {
      workspace_id: input.workspaceId,
      brand_id: input.brandId,
      creative_strategy_id: input.creativeStrategyId,
      post_id: input.postId ?? null,
      slideshow_id: input.slideshowId ?? null,
      slideshow_slide_id: input.slideshowSlideId ?? null,
      requested_creative_format: input.resolution.originalRequestedFormat,
      resolved_creative_format: input.resolution.selectedFormat,
      source_type: candidate.type,
      source_id:
        isSelected && input.selectedSourceId !== undefined
          ? input.selectedSourceId
          : (candidate.id ?? null),
      source_url: candidate.sourceUrl ?? null,
      candidate_score: scoreCreativeSource(candidate),
      score_breakdown: scoreBreakdown(candidate),
      selected: isSelected,
      selection_reason: isSelected
        ? candidate.type === "typography"
          ? "intentional_typography_selected"
          : input.resolution.fallbackApplied
            ? "selected_after_strategy_fallback"
            : "highest_ranked_eligible_source"
        : null,
      rejection_reason: isSelected ? null : (rejection?.reason ?? null),
      fallback_applied: isSelected && input.resolution.fallbackApplied,
      fallback_reason: isSelected
        ? (input.resolution.fallbackReason ?? null)
        : null,
      provider: isSelected && recordsProvider ? (input.provider ?? null) : null,
      provider_model:
        isSelected && recordsProvider ? (input.providerModel ?? null) : null,
      generation_id: isSelected ? (input.generationId ?? null) : null,
      workspace_visual_preference:
        input.visualSettings?.workspacePreference ?? null,
      slideshow_visual_override:
        input.visualSettings?.slideshowOverride ?? null,
      effective_visual_preference:
        input.visualSettings?.effectivePreference ?? null,
      stock_allowed: input.visualSettings?.stockAllowed ?? null,
      ai_allowed: input.visualSettings?.aiAllowed ?? null,
      evidence_override: input.visualSettings?.evidenceOverride ?? false,
      metadata: { ...candidate.metadata, ...input.metadata },
    };
  });
  if (!rows.length) return { persisted: 0 };
  const { error } = await createSupabaseAdminClient()
    .from("creative_source_selections")
    .insert(rows);
  if (error) throw error;
  return { persisted: rows.length };
}
