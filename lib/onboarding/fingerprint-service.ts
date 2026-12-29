import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { visualFingerprint } from "./fingerprint";

function assetScore(asset: Record<string, unknown>) {
  const width = Number(asset.width ?? 0);
  const height = Number(asset.height ?? 0);
  const metadata = (asset.metadata ?? {}) as Record<string, unknown>;
  const location = [
    asset.candidate_url,
    metadata.alt_text,
    metadata.nearby_heading,
    metadata.nearby_text,
  ]
    .filter((value) => typeof value === "string")
    .join(" ")
    .toLowerCase();
  const duplicate = Boolean(
    asset.source_fingerprint &&
    asset.candidate_type !== "LOGO" &&
    /duplicate/.test(String(metadata.quality_warning ?? "")),
  );
  const placeholder = /(placeholder|spacer|pixel|tracking|favicon|sprite)/.test(
    location,
  );
  const decorative =
    asset.inferred_asset_type === "decorative" ||
    asset.candidate_type === "FAVICON";
  const lowResolution =
    Boolean(metadata.quality_warning === "LOW_RESOLUTION") ||
    (width > 0 && height > 0 && (width < 480 || height < 480));
  const score = {
    businessRelevance:
      asset.candidate_type === "LOGO"
        ? 1
        : asset.related_product_or_service
          ? 0.9
          : 0.5,
    visualQuality: lowResolution ? 0.2 : 0.75,
    brandRelevance: asset.candidate_type === "LOGO" ? 1 : 0.6,
    contentUsability:
      decorative || placeholder ? 0.1 : lowResolution ? 0.3 : 0.75,
    pageImportance: /pricing|product|service|feature|home/.test(location)
      ? 0.8
      : 0.45,
    resolutionScore: lowResolution ? 0.2 : 0.8,
    duplicateProbability: duplicate ? 1 : 0,
    placeholderProbability: placeholder ? 1 : 0,
    decorativeProbability: decorative ? 1 : 0,
    staleProbability: 0,
  };
  const classification = placeholder
    ? "PLACEHOLDER"
    : duplicate
      ? "DUPLICATE"
      : lowResolution
        ? "LOW_RESOLUTION"
        : decorative
          ? "DECORATIVE_ONLY"
          : asset.candidate_type === "LOGO" || asset.related_product_or_service
            ? "PREFERRED_CANDIDATE"
            : "REVIEW_REQUIRED";
  return { classification, score };
}

export class OnboardingFingerprintService {
  constructor(private readonly database: SupabaseClient) {}

  async recordQuickScan(input: {
    workspaceId: string;
    brandId: string;
    runId: string;
    colours: string[];
    fonts: string[];
  }) {
    const [
      { data: brand, error: brandError },
      { data: sources, error: sourcesError },
      { data: assets, error: assetsError },
    ] = await Promise.all([
      this.database
        .from("brands")
        .select(
          "primary_colour,secondary_colour,accent_colour,visual_style,heading_font,body_font,short_description,target_audience,business_type,brand_voice,default_call_to_action",
        )
        .eq("id", input.brandId)
        .single(),
      this.database
        .from("brand_sources")
        .select("id")
        .eq("brand_id", input.brandId)
        .order("fetched_at", { ascending: false })
        .limit(12),
      this.database
        .from("business_research_assets")
        .select(
          "id,candidate_url,candidate_type,width,height,metadata,inferred_asset_type,related_product_or_service,source_fingerprint",
        )
        .eq("research_run_id", input.runId),
    ]);
    if (brandError || sourcesError || assetsError)
      throw brandError ?? sourcesError ?? assetsError;
    const evidenceIds = (sources ?? []).map((source) => source.id);
    const assetIds = (assets ?? []).map((asset) => asset.id);
    const DEFAULT_COLOURS = new Set(["#6F4E37", "#C45A2D", "#EADFD0", "#F7F3EE", "#2B211B"]);
    const extractedHexes = input.colours
      .map((c) => c.trim().toUpperCase())
      .filter((c) => /^#[0-9A-F]{6}$/.test(c) && c !== "#FFFFFF" && c !== "#000000");
    const brandPatch: Record<string, string> = {};
    if (
      extractedHexes[0] &&
      (!brand.primary_colour || DEFAULT_COLOURS.has(brand.primary_colour.toUpperCase()))
    ) {
      brandPatch.primary_colour = extractedHexes[0];
    }
    if (
      extractedHexes[1] &&
      (!brand.accent_colour || DEFAULT_COLOURS.has(brand.accent_colour.toUpperCase()))
    ) {
      brandPatch.accent_colour = extractedHexes[1];
    }
    if (
      extractedHexes[2] &&
      (!brand.secondary_colour || DEFAULT_COLOURS.has(brand.secondary_colour.toUpperCase()))
    ) {
      brandPatch.secondary_colour = extractedHexes[2];
    }
    if (!brand.heading_font && input.fonts[0]) {
      brandPatch.heading_font = input.fonts[0];
    }
    if (!brand.body_font && (input.fonts[1] ?? input.fonts[0])) {
      brandPatch.body_font = input.fonts[1] ?? input.fonts[0];
    }
    if (Object.keys(brandPatch).length > 0) {
      await this.database
        .from("brands")
        .update(brandPatch)
        .eq("id", input.brandId);
    }

    const colours = [
      ...new Set(
        [
          ...input.colours,
          brandPatch.primary_colour ?? brand.primary_colour,
          brandPatch.secondary_colour ?? brand.secondary_colour,
          brandPatch.accent_colour ?? brand.accent_colour,
        ].filter((value): value is string => Boolean(value)),
      ),
    ];
    const fingerprint = visualFingerprint({
      colours,
      headingFont: brandPatch.heading_font ?? brand.heading_font ?? input.fonts[0],
      bodyFont: brandPatch.body_font ?? brand.body_font ?? input.fonts[1] ?? input.fonts[0],
      style: brand.visual_style,
      assetIds,
    });
    const { error: fingerprintError } = await this.database
      .from("brand_fingerprints")
      .upsert(
        [
          {
            workspace_id: input.workspaceId,
            brand_id: input.brandId,
            fingerprint_type: "VISUAL",
            version: 1,
            status: "PROVISIONAL",
            data: fingerprint,
            confidence: 0.65,
            source_evidence_ids: evidenceIds,
          },
          {
            workspace_id: input.workspaceId,
            brand_id: input.brandId,
            fingerprint_type: "BUSINESS",
            version: 1,
            status: "PROVISIONAL",
            data: {
              businessType: brand.business_type ?? null,
              description: brand.short_description ?? null,
              targetAudience: brand.target_audience
                ? [brand.target_audience]
                : [],
              primaryCta: brand.default_call_to_action ?? null,
              safeClaims: [],
            },
            confidence: brand.short_description ? 0.65 : 0.35,
            source_evidence_ids: evidenceIds,
          },
          {
            workspace_id: input.workspaceId,
            brand_id: input.brandId,
            fingerprint_type: "VOICE",
            version: 1,
            status: "PROVISIONAL",
            data: {
              tone: brand.brand_voice ? [brand.brand_voice] : [],
              sentenceStyle: null,
              vocabulary: { preferred: [], avoided: [] },
              callToAction: brand.default_call_to_action ?? null,
            },
            confidence: brand.brand_voice ? 0.55 : 0.2,
            source_evidence_ids: evidenceIds,
          },
          {
            workspace_id: input.workspaceId,
            brand_id: input.brandId,
            fingerprint_type: "PERFORMANCE",
            version: 1,
            status: "PROVISIONAL",
            data: {
              topics: [],
              formats: [],
              platformPerformance: [],
              fatigue: [],
            },
            confidence: 0,
            source_evidence_ids: [],
          },
        ],
        { onConflict: "brand_id,fingerprint_type,version" },
      );
    if (fingerprintError) throw fingerprintError;
    const { error: decisionError } = await this.database
      .from("extracted_decisions")
      .insert([
        {
          workspace_id: input.workspaceId,
          brand_id: input.brandId,
          decision_type: "VISUAL_FINGERPRINT",
          value_json: fingerprint,
          confidence: 0.65,
          reasoning:
            "Normalised from quick-scan website colours, typography and eligible assets.",
          source_ids: evidenceIds,
          method: "deterministic",
        },
        {
          workspace_id: input.workspaceId,
          brand_id: input.brandId,
          decision_type: "LOGO_SELECTION",
          value_json: { candidateAssetIds: assetIds },
          confidence: assetIds.length ? 0.7 : 0.2,
          reasoning:
            "Logo candidates remain proposed until confirmed by the customer.",
          source_ids: evidenceIds,
          method: "deterministic",
        },
        {
          workspace_id: input.workspaceId,
          brand_id: input.brandId,
          decision_type: "BUSINESS_TYPE",
          value_json: { businessType: brand.business_type ?? null },
          confidence: brand.business_type ? 0.6 : 0.2,
          reasoning:
            "Business type remains reviewable until the customer confirms it.",
          source_ids: evidenceIds,
          method: "deterministic",
        },
      ]);
    if (decisionError) throw decisionError;
    if (assets?.length) {
      const { error: scoreError } = await this.database
        .from("asset_discovery_scores")
        .upsert(
          assets.map((asset) => ({
            research_asset_id: asset.id,
            workspace_id: input.workspaceId,
            brand_id: input.brandId,
            ...assetScore(asset),
          })),
          { onConflict: "research_asset_id" },
        );
      if (scoreError) throw scoreError;
    }
  }
}
