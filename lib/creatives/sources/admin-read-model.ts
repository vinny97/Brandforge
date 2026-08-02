import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type CreativeSourceDiagnostic = {
  strategyId: string;
  projectId: string | null;
  createdAt: string;
  requestedFormat: string;
  resolvedFormat: string;
  workspacePreference: string | null;
  slideshowOverride: string | null;
  effectivePreference: string | null;
  evidenceOverride: boolean;
  selected: {
    sourceType: string;
    sourceId: string | null;
    score: number | null;
    reason: string | null;
    provider: string | null;
    providerModel: string | null;
    fallbackApplied: boolean;
    fallbackReason: string | null;
    metadata: Record<string, unknown>;
  } | null;
  alternatives: Array<{
    sourceType: string;
    sourceId: string | null;
    score: number | null;
    rejectionReason: string | null;
    metadata: Record<string, unknown>;
  }>;
};

export async function getCreativeSourceDiagnostics(input: {
  workspaceId: string;
  limit?: number;
}): Promise<CreativeSourceDiagnostic[]> {
  const limit = Math.min(100, Math.max(1, input.limit ?? 20));
  const database = createSupabaseAdminClient();
  const { data: selections, error } = await database
    .from("creative_source_selections")
    .select(
      "creative_strategy_id,requested_creative_format,resolved_creative_format,source_type,source_id,candidate_score,selected,selection_reason,rejection_reason,fallback_applied,fallback_reason,provider,provider_model,workspace_visual_preference,slideshow_visual_override,effective_visual_preference,evidence_override,metadata,created_at",
    )
    .eq("workspace_id", input.workspaceId)
    .order("created_at", { ascending: false })
    .limit(limit * 8);
  if (error) throw error;
  const strategyIds = [
    ...new Set((selections ?? []).map((row) => row.creative_strategy_id)),
  ].slice(0, limit);
  if (!strategyIds.length) return [];
  const { data: strategies, error: strategiesError } = await database
    .from("creative_strategies")
    .select("id,project_id")
    .eq("workspace_id", input.workspaceId)
    .in("id", strategyIds);
  if (strategiesError) throw strategiesError;
  const projectByStrategy = new Map(
    (strategies ?? []).map((strategy) => [strategy.id, strategy.project_id]),
  );
  return strategyIds.map((strategyId) => {
    const rows = (selections ?? []).filter(
      (row) => row.creative_strategy_id === strategyId,
    );
    const selected = rows.find((row) => row.selected);
    return {
      strategyId,
      projectId: projectByStrategy.get(strategyId) ?? null,
      createdAt: rows[0]?.created_at ?? new Date(0).toISOString(),
      requestedFormat: rows[0]?.requested_creative_format ?? "unknown",
      resolvedFormat: rows[0]?.resolved_creative_format ?? "unknown",
      workspacePreference: selected?.workspace_visual_preference ?? null,
      slideshowOverride: selected?.slideshow_visual_override ?? null,
      effectivePreference: selected?.effective_visual_preference ?? null,
      evidenceOverride: selected?.evidence_override ?? false,
      selected: selected
        ? {
            sourceType: selected.source_type,
            sourceId: selected.source_id,
            score: selected.candidate_score,
            reason: selected.selection_reason,
            provider: selected.provider,
            providerModel: selected.provider_model,
            fallbackApplied: selected.fallback_applied,
            fallbackReason: selected.fallback_reason,
            metadata:
              selected.metadata && typeof selected.metadata === "object"
                ? (selected.metadata as Record<string, unknown>)
                : {},
          }
        : null,
      alternatives: rows
        .filter((row) => !row.selected)
        .map((row) => ({
          sourceType: row.source_type,
          sourceId: row.source_id,
          score: row.candidate_score,
          rejectionReason: row.rejection_reason,
          metadata:
            row.metadata && typeof row.metadata === "object"
              ? (row.metadata as Record<string, unknown>)
              : {},
        })),
    };
  });
}
