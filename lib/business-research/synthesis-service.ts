import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { buildBusinessEvidencePack } from "./business-facts";
import {
  confidenceLevel,
  serializeProfileAudience,
  synthesizeBusinessProfileFromEvidence,
} from "./fact-synthesis";
import { isDeepScanAfterPreviewEnabled } from "@/lib/config/features";
import { shouldReplaceBusinessFact } from "./source-priority";
import { BusinessResearchService } from "./service";
import { validateBusinessDescription } from "./synthesis";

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

    const summary = (run.result_summary ?? {}) as Record<string, unknown>;
    const summaryOfferings = Array.isArray(summary.offerings)
      ? (summary.offerings as Array<{ name?: unknown; type?: unknown }>)
      : [];
    const firecrawlStructuredFacts =
      summary.firecrawlStructuredFacts &&
      typeof summary.firecrawlStructuredFacts === "object"
        ? (summary.firecrawlStructuredFacts as {
            descriptionEvidence?: string[];
            products?: Array<{ name?: string; description?: string | null }>;
            services?: Array<{ name?: string; description?: string | null }>;
            features?: string[];
            targetCustomers?: string[];
            businessModel?: string | null;
            locations?: string[];
            offers?: string[];
            keyDifferentiators?: string[];
            claims?: string[];
            sourceUrl?: string | null;
          })
        : null;
    const extractionConfidence =
      typeof summary.extractionConfidence === "number"
        ? summary.extractionConfidence
        : null;

    // Multi-page evidence pack → fact-only synthesis (not homepage guess).
    const pack = buildBusinessEvidencePack({
      businessName: brand.name,
      industry: brand.industry,
      sources: sources ?? [],
      summaryOfferings,
      firecrawlStructuredFacts,
      extractionConfidence,
    });
    const profile = await synthesizeBusinessProfileFromEvidence(pack);
    const level = confidenceLevel(profile.confidence);

    const descriptionCheck = profile.description
      ? validateBusinessDescription({
          description: profile.description,
          hasOfferingEvidence: Boolean(
            profile.offerings.length ||
              profile.category ||
              brand.industry ||
              pack.pageCount > 0,
          ),
        })
      : { valid: false as const };
    const finalDescription =
      descriptionCheck.valid && "description" in descriptionCheck
        ? descriptionCheck.description
        : null;

    const homepageSource =
      (sources ?? []).find(
        (source) => source.source_url === run.canonical_url,
      ) ?? (sources ?? [])[0];

    const evidenceRows = [
      {
        workspace_id: run.workspace_id,
        brand_id: run.brand_id,
        field_type: "BUSINESS_DESCRIPTION",
        value_json: {
          description: finalDescription,
          confidence: profile.confidence,
          confidenceLevel: level,
          uncertaintyNotes: profile.uncertaintyNotes,
          pageCount: pack.pageCount,
          offerings: profile.offerings,
          audiences: profile.audiences,
          location: profile.location,
          category: profile.category,
        },
        source_type: finalDescription ? "WEBSITE" : "AI_INFERENCE",
        source_url: homepageSource?.source_url ?? null,
        source_page_title: homepageSource?.source_title ?? null,
        supporting_text: pack.aboutSnippets.join("\n").slice(0, 1_000) || null,
        confidence: level,
        confirmation_status: "PROPOSED",
      },
      ...(profile.category
        ? [
            {
              workspace_id: run.workspace_id,
              brand_id: run.brand_id,
              field_type: "BUSINESS_CATEGORY",
              value_json: { category: profile.category },
              source_type: "WEBSITE" as const,
              source_url: homepageSource?.source_url ?? null,
              source_page_title: homepageSource?.source_title ?? null,
              supporting_text: null as string | null,
              confidence: level,
              confirmation_status: "PROPOSED",
            },
          ]
        : []),
      ...(profile.location
        ? [
            {
              workspace_id: run.workspace_id,
              brand_id: run.brand_id,
              field_type: "BUSINESS_LOCATION",
              value_json: { location: profile.location },
              source_type: "WEBSITE" as const,
              source_url: homepageSource?.source_url ?? null,
              source_page_title: homepageSource?.source_title ?? null,
              supporting_text: null as string | null,
              confidence: level,
              confirmation_status: "PROPOSED",
            },
          ]
        : []),
    ];
    await this.database.from("business_fact_evidence").insert(evidenceRows);

    // Persist high-score offerings only (never section chrome).
    const { data: existingOfferings } = await this.database
      .from("products_services")
      .select("name,type,provenance")
      .eq("brand_id", run.brand_id);
    const existingNames = new Set(
      (existingOfferings ?? []).map((item) => item.name.toLowerCase()),
    );
    const protectedNames = new Set(
      (existingOfferings ?? [])
        .filter((item) =>
          ["CONFIRMED", "MANUAL", "LEARNED"].includes(
            String(item.provenance ?? ""),
          ),
        )
        .map((item) => item.name.toLowerCase()),
    );
    const inferredOfferings = profile.offerings.filter(
      (name) =>
        !existingNames.has(name.toLowerCase()) &&
        !protectedNames.has(name.toLowerCase()),
    );
    if (inferredOfferings.length)
      await this.database.from("products_services").insert(
        inferredOfferings.map((name) => ({
          brand_id: run.brand_id,
          type: "PRODUCT",
          name,
          provenance: "INFERRED",
        })),
      );

    // Deactivate previously inferred junk not in the accepted set.
    const accepted = new Set(
      profile.offerings.map((name) => name.toLowerCase()),
    );
    const junkInferred = (existingOfferings ?? []).filter(
      (item) =>
        String(item.provenance ?? "") === "INFERRED" &&
        !accepted.has(item.name.toLowerCase()) &&
        !protectedNames.has(item.name.toLowerCase()),
    );
    if (junkInferred.length) {
      await this.database
        .from("products_services")
        .update({ is_active: false })
        .eq("brand_id", run.brand_id)
        .eq("provenance", "INFERRED")
        .in(
          "name",
          junkInferred.map((item) => item.name),
        );
    }

    const currentValidation = validateBusinessDescription({
      description: brand.short_description,
      hasOfferingEvidence: true,
    });
    const currentSource = onboarding?.core_completed_at
      ? "CUSTOMER_CONFIRMED"
      : "WEBSITE";
    const proposedSource = finalDescription ? "WEBSITE" : "AI_INFERENCE";
    // Only auto-apply descriptions when we have at least MEDIUM confidence.
    const canAutoApplyDescription =
      Boolean(finalDescription) &&
      level !== "LOW" &&
      !currentValidation.valid &&
      shouldReplaceBusinessFact({
        current: currentSource,
        proposed: proposedSource,
      });

    const proposedAudience = serializeProfileAudience(profile);
    const canAutoApplyAudience =
      Boolean(proposedAudience) &&
      !String(brand.target_audience ?? "").trim() &&
      !onboarding?.core_completed_at &&
      level !== "LOW";

    const brandPatch: Record<string, unknown> = {};
    if (canAutoApplyDescription && !onboarding?.core_completed_at) {
      brandPatch.short_description = finalDescription;
      brandPatch.detailed_description =
        brand.detailed_description || finalDescription;
    }
    if (canAutoApplyAudience) {
      brandPatch.target_audience = proposedAudience;
    }
    // Always store category/location hints when empty and evidence exists.
    if (
      !onboarding?.core_completed_at &&
      profile.category &&
      !String(brand.industry ?? "").trim()
    ) {
      brandPatch.industry = profile.category;
    }
    if (Object.keys(brandPatch).length) {
      const { error } = await this.database
        .from("brands")
        .update(brandPatch)
        .eq("id", run.brand_id);
      if (error) throw error;
    } else if (
      finalDescription &&
      currentValidation.valid &&
      brand.short_description !== finalDescription
    ) {
      await this.database.from("business_fact_conflicts").insert({
        workspace_id: run.workspace_id,
        brand_id: run.brand_id,
        field_type: "BUSINESS_DESCRIPTION",
        current_value: { description: brand.short_description },
        proposed_value: { description: finalDescription },
        current_source_type: currentSource,
        proposed_source_type: proposedSource,
      });
    }

    // Attach synthesis summary for status/discoveries and review UX.
    await this.database
      .from("business_research_runs")
      .update({
        result_summary: {
          ...summary,
          profileSynthesis: {
            description: finalDescription,
            offerings: profile.offerings,
            primaryOffering: profile.primaryOffering,
            audiences: profile.audiences,
            category: profile.category,
            location: profile.location,
            businessModel: profile.businessModel,
            keyDifferentiators: profile.keyDifferentiators,
            contentSafeClaims: profile.contentSafeClaims,
            confidence: profile.confidence,
            confidenceLevel: level,
            uncertaintyNotes: profile.uncertaintyNotes,
            pageCount: pack.pageCount,
            acceptedOfferingCount: pack.acceptedOfferings.length,
            extractionConfidence: pack.extractionConfidence,
            readiness: {
              needsManualDescription: !finalDescription || level === "LOW",
              level,
            },
          },
        },
      })
      .eq("id", runId);

    await this.database
      .from("workspace_onboarding")
      .update({ status: "REVIEW_REQUIRED", brand_id: run.brand_id })
      .eq("workspace_id", run.workspace_id);

    if (
      isDeepScanAfterPreviewEnabled() &&
      finalDescription &&
      level !== "LOW" &&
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
      description: finalDescription,
      needsManualDescription: !finalDescription || level === "LOW",
      confidence: profile.confidence,
      confidenceLevel: level,
      previewBatchId: null,
    };
  }
}
