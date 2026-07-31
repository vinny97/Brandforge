import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { CreativeStrategy, PersistedCreativeStrategy } from "./types";

export async function persistCreativeStrategy(input: {
  workspaceId: string;
  brandId: string;
  projectId: string;
  campaignId?: string | null;
  strategy: CreativeStrategy;
  status?: "SHADOW_GENERATED" | "GENERATED";
}): Promise<PersistedCreativeStrategy> {
  const { data, error } = await createSupabaseAdminClient()
    .from("creative_strategies")
    .upsert(
      {
        workspace_id: input.workspaceId,
        brand_id: input.brandId,
        project_id: input.projectId,
        campaign_id: input.campaignId ?? null,
        version: input.strategy.version,
        content_goal: input.strategy.contentGoal,
        creative_format: input.strategy.creativeFormat,
        content_pillar: input.strategy.contentPillar,
        visual_subject: input.strategy.visualSubject,
        visual_concept: input.strategy.visualConcept,
        strategy_json: input.strategy,
        confidence: input.strategy.confidence,
        status: input.status ?? "SHADOW_GENERATED",
      },
      { onConflict: "project_id,version" },
    )
    .select("id,project_id")
    .single();
  if (error) throw error;
  return { id: data.id, projectId: data.project_id, strategy: input.strategy };
}
