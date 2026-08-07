import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { getCreativeIntelligenceProvider } from "@/lib/brandforge/provider-registry";
import {
  deterministicBusinessDescription,
  meaningfulOfferingCandidates,
  proposeAudienceCandidates,
  serializeAudienceTags,
  sourceBusinessDescription,
  validateBusinessDescription,
} from "./synthesis";
import { extractBusinessFacts, rankHospitalityOfferings } from "./extraction";
import { isDeepScanAfterPreviewEnabled } from "@/lib/config/features";
import { shouldReplaceBusinessFact } from "./source-priority";
import { BusinessResearchService } from "./service";

export class BusinessProfileSynthesisService {
  constructor(private readonly database: SupabaseClient) {}

  async process(runId: string) {
    const { data: run, error: runError } = await this.database
      .from("business_research_runs")
      .select("*")
      .eq("id", runId)
      .single();
    if (runError) throw runError;
    const [
      { data: brand, error: brandError },
      { data: sources, error: sourcesError },
      { data: onboarding, error: onboardingError },
    ] = await Promise.all([
      this.database.from("brands").select("*").eq("id", run.brand_id).single(),
      this.database
        .from("brand_sources")
        .select("id,source_title,source_url,extracted_text,metadata")
        .eq("brand_id", run.brand_id)
        .gte("fetched_at", run.started_at ?? run.created_at)
        .order("fetched_at", { ascending: false })
        .limit(12),
      this.database
        .from("workspace_onboarding")
        .select("core_completed_at")
        .eq("workspace_id", run.workspace_id)
        .maybeSingle(),
    ]);
    if (brandError) throw brandError;
    if (sourcesError) throw sourcesError;
    if (onboardingError) throw onboardingError;
    const extracted = extractBusinessFacts(sources ?? []);
    const homepageSource =
      (sources ?? []).find(
        (source) => source.source_url === run.canonical_url,
      ) ?? (sources ?? [])[0];
    const summary = (run.result_summary ?? {}) as Record<string, unknown>;
    const offerings = Array.isArray(summary.offerings)
      ? (summary.offerings as Array<{ name?: unknown; type?: unknown }>)
      : [];
    const products = rankHospitalityOfferings(
      meaningfulOfferingCandidates([
        ...offerings
          .filter((item) => item.type === "PRODUCT")
          .map((item) => String(item.name ?? ""))
          .filter(Boolean),
        ...extracted.products,
      ]),
    );
    const services = meaningfulOfferingCandidates([
      ...offerings
        .filter((item) => item.type === "SERVICE")
        .map((item) => String(item.name ?? ""))
        .filter(Boolean),
      ...extracted.services,
    ]);
    const homepageMetadata =
      homepageSource?.metadata && typeof homepageSource.metadata === "object"
        ? (homepageSource.metadata as Record<string, unknown>)
        : {};
    const homepageDescription =
      typeof homepageMetadata.description === "string"
        ? homepageMetadata.description
        : null;
    const hasOfferingEvidence = Boolean(
      products.length ||
      services.length ||
      brand.industry ||
      homepageSource?.source_title,
    );
    let proposed: string | null =
      sourceBusinessDescription(homepageDescription);
    if (!proposed) {
      try {
        const generated =
          await getCreativeIntelligenceProvider().generateBrandProfile({
            sources: (sources ?? []).map((source) => ({
              id: source.id,
              title: source.source_title ?? "",
              content: `${typeof source.metadata === "object" && source.metadata && "description" in source.metadata ? `Page description: ${String((source.metadata as Record<string, unknown>).description ?? "")}\n` : ""}${String(source.extracted_text ?? "").slice(0, 20_000)}`,
            })),
          });
        const validated = validateBusinessDescription({
          description: generated.data.shortDescription,
          hasOfferingEvidence,
        });
        if (validated.valid && validated.description)
          proposed = validated.description;
      } catch {
        // A deterministic, evidence-only synthesis is used below when possible.
      }
    }
    if (!proposed)
      proposed = deterministicBusinessDescription({
        name: brand.name,
        category: brand.industry || extracted.category,
        products,
        services,
        location: extracted.location,
        sourceTitle: homepageSource?.source_title,
        sourceDescription: homepageDescription,
      });
    const validation = validateBusinessDescription({
      description: proposed,
      hasOfferingEvidence,
    });
    const source = homepageSource;
    const evidenceRows = [
      {
        workspace_id: run.workspace_id,
        brand_id: run.brand_id,
        field_type: "BUSINESS_DESCRIPTION",
        value_json: {
          description: validation.valid ? validation.description : null,
        },
        source_type: validation.valid ? "WEBSITE" : "AI_INFERENCE",
        source_url: source?.source_url ?? null,
        source_page_title: source?.source_title ?? null,
        supporting_text: source?.extracted_text?.slice(0, 1_000) ?? null,
        confidence: validation.valid ? "MEDIUM" : "LOW",
        confirmation_status: "PROPOSED",
      },
      ...[
        extracted.category
          ? {
              field_type: "BUSINESS_CATEGORY",
              value_json: { category: extracted.category },
            }
          : null,
        extracted.location
          ? {
              field_type: "BUSINESS_LOCATION",
              value_json: { location: extracted.location },
            }
          : null,
      ]
        .filter(Boolean)
        .map((item) => ({
          workspace_id: run.workspace_id,
          brand_id: run.brand_id,
          field_type: item!.field_type,
          value_json: item!.value_json,
          source_type: "WEBSITE",
          source_url: source?.source_url ?? null,
          source_page_title: source?.source_title ?? null,
          supporting_text: extracted.evidence.slice(0, 1_000),
          confidence: "LOW",
          confirmation_status: "PROPOSED",
        })),
    ];
    await this.database.from("business_fact_evidence").insert(evidenceRows);
    const { data: existingOfferings } = await this.database
      .from("products_services")
      .select("name,type,provenance")
      .eq("brand_id", run.brand_id);
    const existingNames = new Set(
      (existingOfferings ?? []).map((item) => item.name.toLowerCase()),
    );
    // Never invent rows that collide with customer-confirmed offerings.
    const protectedNames = new Set(
      (existingOfferings ?? [])
        .filter((item) =>
          ["CONFIRMED", "MANUAL", "LEARNED"].includes(
            String(item.provenance ?? ""),
          ),
        )
        .map((item) => item.name.toLowerCase()),
    );
    const inferredOfferings = [
      ...products.map((name) => ({ type: "PRODUCT", name })),
      ...services.map((name) => ({ type: "SERVICE", name })),
    ].filter(
      (item) =>
        !existingNames.has(item.name.toLowerCase()) &&
        !protectedNames.has(item.name.toLowerCase()),
    );
    if (inferredOfferings.length)
      await this.database.from("products_services").insert(
        inferredOfferings.map((item) => ({
          brand_id: run.brand_id,
          type: item.type,
          name: item.name,
          provenance: "INFERRED",
        })),
      );
    const currentValidation = validateBusinessDescription({
      description: brand.short_description,
      hasOfferingEvidence: true,
    });
    const currentSource = onboarding?.core_completed_at
      ? "CUSTOMER_CONFIRMED"
      : "WEBSITE";
    const proposedSource = validation.valid ? "WEBSITE" : "AI_INFERENCE";
    const canAutoApplyDescription =
      validation.valid &&
      !currentValidation.valid &&
      shouldReplaceBusinessFact({
        current: currentSource,
        proposed: proposedSource,
      });
    const audienceTags = proposeAudienceCandidates({
      sourceTexts: [
        homepageDescription ?? "",
        homepageSource?.source_title ?? "",
        homepageSource?.extracted_text?.slice(0, 8_000) ?? "",
        ...(sources ?? []).slice(0, 4).map((source) =>
          String(source.extracted_text ?? "").slice(0, 4_000),
        ),
      ],
      category: brand.industry || extracted.category,
      products,
      services,
      location: extracted.location,
      name: brand.name,
    });
    const proposedAudience = serializeAudienceTags(audienceTags);
    const canAutoApplyAudience =
      Boolean(proposedAudience) &&
      !String(brand.target_audience ?? "").trim() &&
      !onboarding?.core_completed_at;

    if (canAutoApplyDescription && !onboarding?.core_completed_at) {
      const { error } = await this.database
        .from("brands")
        .update({
          short_description: validation.description,
          detailed_description:
            brand.detailed_description || validation.description,
          ...(canAutoApplyAudience
            ? { target_audience: proposedAudience }
            : {}),
        })
        .eq("id", run.brand_id);
      if (error) throw error;
    } else if (canAutoApplyAudience) {
      const { error } = await this.database
        .from("brands")
        .update({ target_audience: proposedAudience })
        .eq("id", run.brand_id);
      if (error) throw error;
    } else if (
      validation.valid &&
      currentValidation.valid &&
      brand.short_description !== validation.description
    ) {
      // Never silently overwrite confirmed or higher-priority descriptions.
      await this.database.from("business_fact_conflicts").insert({
        workspace_id: run.workspace_id,
        brand_id: run.brand_id,
        field_type: "BUSINESS_DESCRIPTION",
        current_value: { description: brand.short_description },
        proposed_value: { description: validation.description },
        current_source_type: currentSource,
        proposed_source_type: proposedSource,
      });
    }
    // Never generate free previews here — the customer must still review the
    // profile, choose photos, and set preferences first.
    await this.database
      .from("workspace_onboarding")
      .update({ status: "REVIEW_REQUIRED", brand_id: run.brand_id })
      .eq("workspace_id", run.workspace_id);
    // Deep enrichment stays best-effort and non-blocking for review.
    if (
      isDeepScanAfterPreviewEnabled() &&
      validation.valid &&
      run.requested_url &&
      run.created_by_user_id
    ) {
      try {
        await new BusinessResearchService(this.database).startDeepScan({
          workspaceId: run.workspace_id,
          brandId: run.brand_id,
          userId: run.created_by_user_id,
          requestedUrl: run.requested_url,
        });
      } catch {
        // Quick-scan profile remains usable without deep research.
      }
    }
    return {
      runId,
      description: validation.valid ? validation.description : null,
      needsManualDescription: !validation.valid,
      previewBatchId: null,
    };
  }
}
