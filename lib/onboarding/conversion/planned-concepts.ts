import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { PreviewContentItem } from "@/lib/onboarding/preview-content";

/**
 * Persist ~20 lightweight planned concepts from the onboarding content plan.
 * Does not fully render — only the three premium FREE_PREVIEW items render.
 */
export async function persistOnboardingPlannedConcepts(input: {
  database: SupabaseClient;
  workspaceId: string;
  brandId: string;
  batchId: string;
  items: Array<PreviewContentItem & { previewRank?: number }>;
  freeItemKeys: Set<string>;
}) {
  const rows = input.items.map((item, index) => ({
    workspace_id: input.workspaceId,
    brand_id: input.brandId,
    batch_id: input.batchId,
    title: item.topic,
    hook: item.headline,
    objective: item.objective,
    category: item.contentPillar,
    recommended_platforms: [item.platform],
    recommended_format: item.format === "CAROUSEL" ? "CAROUSEL" : "IMAGE",
    product_or_service: null as string | null,
    content_category: item.contentPillar,
    suggested_day: item.recommendedDay ?? index + 1,
    creative_pattern: item.templateKey,
    visual_direction: item.rationale,
    required_assets: [] as string[],
    status: input.freeItemKeys.has(item.itemKey)
      ? "SELECTED_FOR_RENDER"
      : "PLANNED",
    score: item.previewScore,
    is_premium_render: input.freeItemKeys.has(item.itemKey),
    metadata: {
      item_key: item.itemKey,
      access_state: item.accessState,
      caption: item.caption,
      cta: item.cta,
    },
  }));

  // Replace prior plan for this batch.
  await input.database
    .from("onboarding_planned_concepts")
    .delete()
    .eq("batch_id", input.batchId);

  const { error } = await input.database
    .from("onboarding_planned_concepts")
    .insert(rows);
  if (error) throw error;
  return { count: rows.length };
}

