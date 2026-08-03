import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { buildPreviewContent, rankPreviewItems } from "./preview-content";

export class OnboardingPreviewService {
  constructor(private readonly database: SupabaseClient) {}

  async prepare(input: { runId: string; workspaceId: string; brandId: string }) {
    const [{ data: existing, error: existingError }, { data: brand, error: brandError }, { data: offerings, error: offeringsError }, { data: sources, error: sourcesError }] = await Promise.all([
      this.database.from("onboarding_preview_batches").select("id,status").eq("brand_id", input.brandId).eq("version", 1).maybeSingle(),
      this.database.from("brands").select("name,short_description,target_audience,business_type,industry,default_call_to_action").eq("id", input.brandId).single(),
      this.database.from("products_services").select("name").eq("brand_id", input.brandId).eq("is_active", true).limit(12),
      this.database.from("brand_sources").select("id").eq("brand_id", input.brandId).order("fetched_at", { ascending: false }).limit(12),
    ]);
    if (existingError || brandError || offeringsError || sourcesError)
      throw existingError ?? brandError ?? offeringsError ?? sourcesError;
    if (existing?.status === "READY" || existing?.status === "UNLOCKED")
      return { batchId: existing.id, reused: true };

    await this.database
      .from("workspace_onboarding")
      .update({ status: "CREATING_CONTENT_PLAN", brand_id: input.brandId })
      .eq("workspace_id", input.workspaceId);
    const evidenceIds = (sources ?? []).map((source) => source.id);
    const plan = rankPreviewItems(
      buildPreviewContent({
        name: brand.name,
        shortDescription: brand.short_description,
        targetAudience: brand.target_audience,
        businessType: brand.business_type,
        industry: brand.industry,
        offerings: (offerings ?? []).map((offering) => offering.name),
        cta: brand.default_call_to_action,
      }).items,
    );
    const batch = existing
      ? { id: existing.id }
      : await this.database
          .from("onboarding_preview_batches")
          .insert({
            workspace_id: input.workspaceId,
            brand_id: input.brandId,
            research_run_id: input.runId,
            business_type: buildPreviewContent({ name: brand.name, businessType: brand.business_type, industry: brand.industry, offerings: [] }).businessType,
            source_evidence_ids: evidenceIds,
          })
          .select("id")
          .single()
          .then(({ data, error }) => {
            if (error || !data) throw error ?? new Error("Preview batch was not created.");
            return data;
          });
    const { error: itemError } = await this.database.from("onboarding_preview_items").upsert(
      plan.map((item) => ({
        batch_id: batch.id,
        item_key: item.itemKey,
        platform: item.platform,
        format: item.format,
        objective: item.objective,
        content_pillar: item.contentPillar,
        topic: item.topic,
        headline: item.headline,
        caption: item.caption,
        cta: item.cta,
        rationale: item.rationale,
        recommended_day: item.recommendedDay,
        template_key: item.templateKey,
        preview_score: item.previewScore,
        preview_rank: item.previewRank,
        access_state: item.accessState,
        generation_status: "COPY_READY",
        source_evidence_ids: evidenceIds,
      })),
      { onConflict: "batch_id,item_key" },
    );
    if (itemError) throw itemError;
    const { error: batchError } = await this.database
      .from("onboarding_preview_batches")
      .update({ status: "READY" })
      .eq("id", batch.id);
    if (batchError) throw batchError;
    const { error: onboardingError } = await this.database
      .from("workspace_onboarding")
      .update({ status: "PREVIEW_READY", brand_id: input.brandId })
      .eq("workspace_id", input.workspaceId);
    if (onboardingError) throw onboardingError;
    return { batchId: batch.id, reused: false };
  }

  async unlockForWorkspace(workspaceId: string) {
    const { data: batches, error: batchesError } = await this.database
      .from("onboarding_preview_batches")
      .select("id")
      .eq("workspace_id", workspaceId)
      .in("status", ["READY", "UNLOCKED"]);
    if (batchesError) throw batchesError;
    const batchIds = (batches ?? []).map((batch) => batch.id);
    if (!batchIds.length) return { unlocked: 0 };
    const { error: itemsError } = await this.database
      .from("onboarding_preview_items")
      .update({ access_state: "UNLOCKED" })
      .in("batch_id", batchIds)
      .eq("access_state", "LOCKED");
    if (itemsError) throw itemsError;
    const { error: batchError } = await this.database
      .from("onboarding_preview_batches")
      .update({ status: "UNLOCKED" })
      .in("id", batchIds);
    if (batchError) throw batchError;
    await this.database
      .from("workspace_onboarding")
      .update({ status: "CORE_COMPLETE", core_completed_at: new Date().toISOString() })
      .eq("workspace_id", workspaceId)
      .eq("status", "AWAITING_UPGRADE");
    return { unlocked: batchIds.length };
  }
}

export async function listOnboardingPreview(
  database: SupabaseClient,
  brandId: string,
) {
  const { data: batch, error: batchError } = await database
    .from("onboarding_preview_batches")
    .select("id,status,period_label,business_type")
    .eq("brand_id", brandId)
    .eq("version", 1)
    .maybeSingle();
  if (batchError) throw batchError;
  if (!batch) return null;
  const { data: items, error: itemsError } = await database
    .from("onboarding_preview_items")
    .select("id,platform,format,objective,content_pillar,topic,headline,caption,cta,rationale,recommended_day,template_key,preview_score,preview_rank,access_state,generation_status")
    .eq("batch_id", batch.id)
    .neq("access_state", "DISCARDED")
    .order("preview_rank");
  if (itemsError) throw itemsError;
  return { ...batch, items: items ?? [] };
}
