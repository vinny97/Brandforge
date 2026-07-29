import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { getCreativeIntelligenceProvider } from "@/lib/brandforge/provider-registry";
import {
  deterministicBusinessDescription,
  validateBusinessDescription,
} from "./synthesis";

export class BusinessProfileSynthesisService {
  constructor(private readonly database: SupabaseClient) {}

  async process(runId: string) {
    const { data: run, error: runError } = await this.database
      .from("business_research_runs")
      .select("*")
      .eq("id", runId)
      .single();
    if (runError) throw runError;
    const [{ data: brand, error: brandError }, { data: sources, error: sourcesError }, { data: onboarding, error: onboardingError }] = await Promise.all([
      this.database.from("brands").select("*").eq("id", run.brand_id).single(),
      this.database.from("brand_sources").select("id,source_title,source_url,extracted_text").eq("brand_id", run.brand_id).gte("fetched_at", run.started_at ?? run.created_at).order("fetched_at", { ascending: false }).limit(12),
      this.database.from("workspace_onboarding").select("core_completed_at").eq("workspace_id", run.workspace_id).maybeSingle(),
    ]);
    if (brandError) throw brandError;
    if (sourcesError) throw sourcesError;
    if (onboardingError) throw onboardingError;
    const summary = (run.result_summary ?? {}) as Record<string, unknown>;
    const offerings = Array.isArray(summary.offerings) ? summary.offerings as Array<{ name?: unknown; type?: unknown }> : [];
    const products = offerings.filter((item) => item.type === "PRODUCT").map((item) => String(item.name ?? "")).filter(Boolean);
    const services = offerings.filter((item) => item.type === "SERVICE").map((item) => String(item.name ?? "")).filter(Boolean);
    const hasOfferingEvidence = Boolean(products.length || services.length || brand.industry);
    let proposed: string | null = null;
    try {
      const generated = await getCreativeIntelligenceProvider().generateBrandProfile({
        sources: (sources ?? []).map((source) => ({
          id: source.id,
          title: source.source_title ?? "",
          content: String(source.extracted_text ?? "").slice(0, 20_000),
        })),
      });
      const validated = validateBusinessDescription({
        description: generated.data.shortDescription,
        hasOfferingEvidence,
      });
      if (validated.valid && validated.description) proposed = validated.description;
    } catch {
      // A deterministic, evidence-only synthesis is used below when possible.
    }
    if (!proposed)
      proposed = deterministicBusinessDescription({
        name: brand.name,
        category: brand.industry,
        products,
        services,
      });
    const validation = validateBusinessDescription({ description: proposed, hasOfferingEvidence });
    const source = (sources ?? [])[0];
    await this.database.from("business_fact_evidence").insert({
      workspace_id: run.workspace_id,
      brand_id: run.brand_id,
      field_type: "BUSINESS_DESCRIPTION",
      value_json: { description: validation.valid ? validation.description : null },
      source_type: validation.valid ? "WEBSITE" : "AI_INFERENCE",
      source_url: source?.source_url ?? null,
      source_page_title: source?.source_title ?? null,
      supporting_text: source?.extracted_text?.slice(0, 1_000) ?? null,
      confidence: validation.valid ? "MEDIUM" : "LOW",
      confirmation_status: "PROPOSED",
    });
    const currentValidation = validateBusinessDescription({ description: brand.short_description, hasOfferingEvidence: true });
    if (!onboarding?.core_completed_at && validation.valid && !currentValidation.valid) {
      const { error } = await this.database.from("brands").update({
        short_description: validation.description,
        detailed_description: brand.detailed_description || validation.description,
      }).eq("id", run.brand_id);
      if (error) throw error;
    } else if (validation.valid && currentValidation.valid && brand.short_description !== validation.description) {
      await this.database.from("business_fact_conflicts").insert({
        workspace_id: run.workspace_id,
        brand_id: run.brand_id,
        field_type: "BUSINESS_DESCRIPTION",
        current_value: { description: brand.short_description },
        proposed_value: { description: validation.description },
        current_source_type: onboarding?.core_completed_at ? "CUSTOMER_CONFIRMED" : "WEBSITE",
        proposed_source_type: "WEBSITE",
      });
    }
    return { runId, description: validation.valid ? validation.description : null, needsManualDescription: !validation.valid };
  }
}
