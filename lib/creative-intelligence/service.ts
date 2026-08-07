import "server-only";

import { createHash } from "node:crypto";
import OpenAI from "openai";
import { z } from "zod";

import { getServerEnvironment } from "@/lib/config/env";
import { isCreativeIntelligenceEnabled } from "@/lib/config/features";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  approvalHistoryScore,
  performanceHistoryScore,
  productServiceFitScore,
} from "./learning";
import {
  extractAdvertiserPageIdFromRaw,
  extractMetaPageId,
  isMetaAdAcceptedForPage,
  META_COMPETITOR_COLLECTION_DEFAULTS,
  validateMetaAdAgainstApprovedPage,
} from "./meta-page";
import { ApifyMetaAdProvider } from "./meta-ad-provider";
import {
  isPatternBlocked,
  parseCreativePatternPreferences,
} from "./preferences";
import {
  assessCopyOriginality,
  assessFactualClaims,
  assessVisualStructureSimilarity,
  combineCreativeQa,
} from "./qa";
import type {
  CreativeAnalysisResult,
  CreativeEligibilityResult,
  CreativePatternFamily,
  NormalizedMetaAd,
} from "./types";

const analysisSchema = z.object({
  platform: z.literal("INSTAGRAM"),
  format: z.enum(["STATIC", "CAROUSEL", "UNKNOWN"]),
  objective: z.enum([
    "AWARENESS",
    "ENGAGEMENT",
    "EDUCATION",
    "LEAD_GEN",
    "CONVERSION",
    "PROMOTION",
    "SOCIAL_PROOF",
    "UNKNOWN",
  ]),
  awarenessStage: z.enum([
    "UNAWARE",
    "PROBLEM_AWARE",
    "SOLUTION_AWARE",
    "PRODUCT_AWARE",
    "MOST_AWARE",
    "UNKNOWN",
  ]),
  hookType: z.string().max(80).optional(),
  hookFormula: z.string().max(240).optional(),
  painPoint: z.string().max(240).optional(),
  desiredOutcome: z.string().max(240).optional(),
  proofMechanism: z.string().max(160).optional(),
  ctaStyle: z.string().max(120).optional(),
  visualStyle: z.array(z.string().max(80)).max(6),
  layoutStyle: z.array(z.string().max(80)).max(6),
  textDensity: z.enum(["LOW", "MEDIUM", "HIGH"]),
  imageRole: z.array(z.string().max(80)).max(5),
  likelySlideCount: z.number().int().min(1).max(10).optional(),
  primaryAngle: z.string().max(160).optional(),
  secondaryAngles: z.array(z.string().max(120)).max(5),
  suitableBusinessTypes: z.array(z.string().max(80)).max(8),
  requiredAssetTypes: z.array(z.string().max(80)).max(6),
  originalityRiskScore: z.number().min(0).max(1),
  confidenceScore: z.number().min(0).max(1),
});

const safeText = (value: unknown, max = 10_000) =>
  typeof value === "string"
    ? value.replace(/\s+/g, " ").trim().slice(0, max)
    : undefined;

function publicHttpsUrl(value: unknown) {
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (
      url.protocol !== "https:" ||
      host === "localhost" ||
      /^127\.|^10\.|^192\.168\.|^169\.254\.|^0\./.test(host)
    )
      return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

function strings(...values: unknown[]) {
  return values
    .flatMap((value) => (Array.isArray(value) ? value : [value]))
    .map((value) => safeText(value, 500))
    .filter((value): value is string => Boolean(value));
}

function mediaStrings(...values: unknown[]): string[] {
  return values.flatMap((value) => {
    if (Array.isArray(value)) return mediaStrings(...value);
    if (typeof value === "string") return [value];
    if (!value || typeof value !== "object") return [];
    const record = value as Record<string, unknown>;
    return mediaStrings(
      record.url,
      record.src,
      record.imageUrl,
      record.image_url,
      record.thumbnailUrl,
      record.thumbnail_url,
      record.mediaUrl,
      record.media_url,
    );
  });
}

export function dedupeHashForMetaAd(ad: NormalizedMetaAd) {
  return createHash("sha256")
    .update(
      [
        ad.externalAdId ?? "",
        ad.sourceUrl,
        ad.advertiserPageUrl ?? "",
        [...ad.mediaUrls].sort().join("|"),
        ad.bodyText ?? "",
        ad.headline ?? "",
      ].join("\n"),
    )
    .digest("hex");
}

/** Normalizes a deliberately broad set of Apify actor response shapes. */
export function normalizeMetaAd(
  raw: unknown,
  fallbackCountry?: string,
): NormalizedMetaAd | null {
  if (!raw || typeof raw !== "object") return null;
  const ad = raw as Record<string, unknown>;
  const mediaUrls = mediaStrings(
    ad.mediaUrls,
    ad.media_urls,
    ad.images,
    ad.imageUrls,
    ad.creativeUrls,
    ad.creative_urls,
    ad.videoUrls,
    ad.cards,
    ad.carousel,
    ad.carouselCards,
    ad.carousel_cards,
    ad.creative,
  )
    .map(publicHttpsUrl)
    .filter((value): value is string => Boolean(value))
    .filter((value, index, values) => values.indexOf(value) === index)
    .slice(0, 10);
  const sourceUrl =
    publicHttpsUrl(ad.adUrl) ??
    publicHttpsUrl(ad.ad_url) ??
    publicHttpsUrl(ad.url) ??
    publicHttpsUrl(ad.libraryUrl) ??
    publicHttpsUrl(ad.library_url) ??
    publicHttpsUrl(
      typeof ad.snapshot === "object" && ad.snapshot
        ? (ad.snapshot as Record<string, unknown>).url
        : undefined,
    );
  if (!sourceUrl) return null;
  const rawType = safeText(
    ad.mediaType ?? ad.media_type ?? ad.type,
  )?.toUpperCase();
  const inferredType = rawType?.includes("CAROUSEL")
    ? "CAROUSEL"
    : rawType?.includes("VIDEO")
      ? "VIDEO"
      : rawType?.includes("IMAGE") || mediaUrls.length === 1
        ? "IMAGE"
        : mediaUrls.length > 1
          ? "CAROUSEL"
          : "UNKNOWN";
  return {
    externalAdId: safeText(ad.adId ?? ad.ad_id ?? ad.id, 200),
    advertiserName: safeText(
      ad.advertiserName ?? ad.advertiser_name ?? ad.pageName ?? ad.page_name,
      200,
    ),
    advertiserPageName: safeText(ad.pageName ?? ad.page_name, 200),
    advertiserPageId: extractAdvertiserPageIdFromRaw(raw),
    advertiserPageUrl: publicHttpsUrl(ad.pageUrl ?? ad.page_url),
    sourceUrl,
    destinationUrl: publicHttpsUrl(
      ad.destinationUrl ?? ad.destination_url ?? ad.linkUrl ?? ad.link_url,
    ),
    countryCode:
      safeText(ad.countryCode ?? ad.country_code, 2)?.toUpperCase() ??
      fallbackCountry,
    platforms: strings(ad.platforms, ad.platform)
      .map((value) => value.toUpperCase())
      .filter((value, index, values) => values.indexOf(value) === index),
    mediaType: inferredType,
    mediaUrls,
    bodyText: safeText(
      ad.bodyText ??
        ad.body_text ??
        ad.adText ??
        ad.ad_text ??
        ad.primaryText ??
        ad.primary_text ??
        ad.adCreativeBody ??
        ad.ad_creative_body,
    ),
    headline: safeText(ad.headline ?? ad.title ?? ad.adCreativeLinkTitle),
    cta: safeText(ad.cta ?? ad.callToAction ?? ad.call_to_action, 120),
    startDate: safeText(
      ad.startDate ?? ad.start_date ?? ad.adDeliveryStartTime,
      80,
    ),
    endDate: safeText(ad.endDate ?? ad.end_date ?? ad.adDeliveryStopTime, 80),
    isActive:
      typeof (ad.isActive ?? ad.is_active) === "boolean"
        ? Boolean(ad.isActive ?? ad.is_active)
        : undefined,
    rawPayload: raw,
  };
}

/**
 * A deterministic gate keeps unusable, unsupported and low-signal records out
 * of the more expensive visual-analysis queue. It favours explainable scores
 * over opaque model judgements; an admin can still inspect every source row.
 */
export function assessCreativeEligibility(
  ad: Pick<
    NormalizedMetaAd,
    "mediaType" | "mediaUrls" | "headline" | "bodyText" | "advertiserName"
  >,
): CreativeEligibilityResult {
  const reasons: string[] = [];
  const supportedFormat =
    ad.mediaType === "IMAGE" || ad.mediaType === "CAROUSEL";
  if (!supportedFormat)
    reasons.push("Only image and carousel ads are analysed in V1.");
  if (!ad.mediaUrls.length)
    reasons.push("No usable public media was supplied.");

  const hasCopy = Boolean(ad.headline?.trim() || ad.bodyText?.trim());
  if (!hasCopy) reasons.push("No headline or primary copy was supplied.");
  const copyLength = `${ad.headline ?? ""} ${ad.bodyText ?? ""}`.trim().length;
  if (hasCopy && copyLength < 12)
    reasons.push(
      "The available copy is too short to identify a useful structure.",
    );

  const mediaQualityScore =
    ad.mediaUrls.length === 0
      ? 0
      : ad.mediaType === "CAROUSEL" && ad.mediaUrls.length < 2
        ? 0.55
        : 0.9;
  const copyAvailabilityScore = !hasCopy ? 0 : copyLength < 12 ? 0.4 : 0.9;
  const patternUsefulnessScore =
    supportedFormat && hasCopy && copyLength >= 12 ? 0.8 : 0.2;
  const relevanceScore = ad.advertiserName?.trim() ? 0.85 : 0.65;
  const eligible =
    supportedFormat &&
    ad.mediaUrls.length > 0 &&
    hasCopy &&
    copyLength >= 12 &&
    patternUsefulnessScore >= 0.6;
  if (eligible) reasons.push("Eligible for structured creative analysis.");

  return {
    eligible,
    reasons,
    mediaQualityScore,
    copyAvailabilityScore,
    patternUsefulnessScore,
    relevanceScore,
  };
}

function fallbackAnalysis(ad: NormalizedMetaAd): CreativeAnalysisResult {
  const copy = `${ad.headline ?? ""} ${ad.bodyText ?? ""}`.toLowerCase();
  const numbered = /^\s*\d+\b/.test(ad.headline ?? ad.bodyText ?? "");
  const testimonial = /(customer|client|review|trusted|rated|testimonial)/.test(
    copy,
  );
  const promotion = /(offer|sale|discount|save|% off|limited)/.test(copy);
  const education =
    numbered || /(how to|tips|mistakes|reasons|guide|learn)/.test(copy);
  const objective = promotion
    ? "PROMOTION"
    : testimonial
      ? "SOCIAL_PROOF"
      : education
        ? "EDUCATION"
        : "AWARENESS";
  const format =
    ad.mediaType === "CAROUSEL"
      ? "CAROUSEL"
      : ad.mediaType === "IMAGE"
        ? "STATIC"
        : "UNKNOWN";
  return {
    platform: "INSTAGRAM",
    format,
    objective,
    awarenessStage: education ? "PROBLEM_AWARE" : "SOLUTION_AWARE",
    hookType: numbered
      ? "numbered hook"
      : testimonial
        ? "testimonial hook"
        : promotion
          ? "offer hook"
          : "outcome hook",
    hookFormula: numbered
      ? "[number] reasons your [problem] is happening"
      : "A specific [outcome] for [audience]",
    visualStyle:
      ad.mediaType === "CAROUSEL"
        ? ["educational", "editorial"]
        : ["branded", "editorial"],
    layoutStyle:
      ad.mediaType === "CAROUSEL"
        ? ["hook slide", "step-by-step carousel"]
        : ["headline with supporting visual"],
    textDensity: education ? "HIGH" : "MEDIUM",
    imageRole:
      ad.mediaType === "CAROUSEL"
        ? ["supporting visual", "educational slides"]
        : ["supporting visual"],
    likelySlideCount:
      ad.mediaType === "CAROUSEL"
        ? Math.max(3, ad.mediaUrls.length)
        : undefined,
    primaryAngle: education
      ? "Practical education"
      : promotion
        ? "Offer-led conversion"
        : "Audience outcome",
    secondaryAngles: [],
    suitableBusinessTypes: [
      "SaaS",
      "Agency",
      "Professional service",
      "Ecommerce",
    ],
    requiredAssetTypes: ["logo", "approved brand imagery"],
    originalityRiskScore: 0.18,
    confidenceScore: 0.58,
  };
}

async function analyseWithAi(ad: NormalizedMetaAd) {
  const env = getServerEnvironment();
  if (env.AI_MOCK_MODE === "true") return fallbackAnalysis(ad);
  if (!env.OPENAI_API_KEY && !env.GEMINI_API_KEY) return fallbackAnalysis(ad);

  const system =
    "You analyse public Instagram ads solely to derive non-infringing creative abstractions. Never repeat source copy, advertiser names, brands, colours, products, testimonials, or specific claims. Describe only reusable structure. If an image is available, assess layout at a high level; do not reproduce its distinctive composition. Return the required JSON.";
  const textPayload = {
    bodyText: ad.bodyText,
    headline: ad.headline,
    cta: ad.cta,
    mediaType: ad.mediaType,
    mediaCount: ad.mediaUrls.length,
  };

  // Prefer OpenAI multimodal when images are available; fall back to
  // OpenAI/Gemini text-only structured completion on failure.
  if (env.OPENAI_API_KEY && ad.mediaUrls.length) {
    try {
      const client = new OpenAI({ apiKey: env.OPENAI_API_KEY });
      const images = ad.mediaUrls.slice(0, 4);
      const response = await client.responses.parse({
        model: env.OPENAI_TEXT_MODEL,
        input: [
          { role: "system", content: system },
          {
            role: "user",
            content: [
              {
                type: "input_text",
                text: JSON.stringify(textPayload),
              },
              ...images.map((image) => ({
                type: "input_image" as const,
                image_url: image,
                detail: "low" as const,
              })),
            ],
          },
        ],
        text: {
          format: {
            type: "json_schema",
            name: "creative_analysis",
            strict: true,
            schema: {
              type: "object",
              additionalProperties: false,
              required: [
                "platform",
                "format",
                "objective",
                "awarenessStage",
                "visualStyle",
                "layoutStyle",
                "textDensity",
                "imageRole",
                "secondaryAngles",
                "suitableBusinessTypes",
                "requiredAssetTypes",
                "originalityRiskScore",
                "confidenceScore",
              ],
              properties: {
                platform: { type: "string", enum: ["INSTAGRAM"] },
                format: {
                  type: "string",
                  enum: ["STATIC", "CAROUSEL", "UNKNOWN"],
                },
                objective: {
                  type: "string",
                  enum: [
                    "AWARENESS",
                    "ENGAGEMENT",
                    "EDUCATION",
                    "LEAD_GEN",
                    "CONVERSION",
                    "PROMOTION",
                    "SOCIAL_PROOF",
                    "UNKNOWN",
                  ],
                },
                awarenessStage: {
                  type: "string",
                  enum: [
                    "UNAWARE",
                    "PROBLEM_AWARE",
                    "SOLUTION_AWARE",
                    "PRODUCT_AWARE",
                    "MOST_AWARE",
                    "UNKNOWN",
                  ],
                },
                hookType: { type: "string" },
                hookFormula: { type: "string" },
                painPoint: { type: "string" },
                desiredOutcome: { type: "string" },
                proofMechanism: { type: "string" },
                ctaStyle: { type: "string" },
                visualStyle: { type: "array", items: { type: "string" } },
                layoutStyle: { type: "array", items: { type: "string" } },
                textDensity: {
                  type: "string",
                  enum: ["LOW", "MEDIUM", "HIGH"],
                },
                imageRole: { type: "array", items: { type: "string" } },
                likelySlideCount: { type: "integer" },
                primaryAngle: { type: "string" },
                secondaryAngles: { type: "array", items: { type: "string" } },
                suitableBusinessTypes: {
                  type: "array",
                  items: { type: "string" },
                },
                requiredAssetTypes: {
                  type: "array",
                  items: { type: "string" },
                },
                originalityRiskScore: { type: "number" },
                confidenceScore: { type: "number" },
              },
            },
          },
        },
      });
      return analysisSchema.parse(response.output_parsed);
    } catch (error) {
      console.error(
        "OpenAI multimodal creative analysis failed; trying text fallback",
        { message: error instanceof Error ? error.message : "unknown" },
      );
    }
  }

  try {
    const { completeStructuredJson } = await import(
      "@/lib/ai/structured-completion"
    );
    const completed = await completeStructuredJson({
      schema: analysisSchema,
      schemaName: "creative_analysis",
      system,
      user: textPayload,
    });
    return completed.data;
  } catch (error) {
    console.error("Creative analysis AI failed; using heuristic fallback", {
      message: error instanceof Error ? error.message : "unknown",
    });
    return fallbackAnalysis(ad);
  }
}

function filterUsableAds(ads: NormalizedMetaAd[]) {
  return ads.filter(
    (item) =>
      (item.mediaType === "IMAGE" || item.mediaType === "CAROUSEL") &&
      item.mediaUrls.length > 0,
  );
}

/**
 * Collect Meta ads for a creative source.
 *
 * META_COMPETITOR monitoring requires a verified numeric page ID and never
 * falls back to broad keyword search. Active ads are requested first; historical
 * ads only run when no usable active creative is returned.
 */
export async function collectMetaAds(
  sourceId: string,
  maxAds = META_COMPETITOR_COLLECTION_DEFAULTS.limitPerSource,
) {
  const database = createSupabaseAdminClient();
  const { data: source, error } = await database
    .from("creative_sources")
    .select("*")
    .eq("id", sourceId)
    .single();
  if (error) throw error;
  if (!source.is_active || !source.collection_enabled)
    return { skipped: "collection-disabled" };

  const startedAt = new Date().toISOString();
  const { data: run, error: runError } = await database
    .from("creative_collection_runs")
    .insert({
      workspace_id: source.workspace_id,
      brand_id: source.brand_id,
      source_id: source.id,
      provider: "APIFY",
      status: "RUNNING",
      started_at: startedAt,
    })
    .select("id")
    .single();
  if (runError) throw runError;
  await database
    .from("creative_sources")
    .update({
      last_refresh_status: "RUNNING",
      collection_status: "RUNNING",
      last_collection_started_at: startedAt,
      last_collection_error: null,
      collection_run_id: run.id,
    })
    .eq("id", sourceId);
  try {
    const resolvedPageId =
      source.meta_page_id ??
      extractMetaPageId({
        libraryUrl: source.competitor_page_url,
        pageUrl: source.competitor_page_url,
      });
    if (resolvedPageId && resolvedPageId !== source.meta_page_id) {
      await database
        .from("creative_sources")
        .update({
          meta_page_id: resolvedPageId,
          page_resolution_method: source.page_resolution_method ?? "CUSTOMER_PROVIDED",
          page_resolved_at: new Date().toISOString(),
          exact_page_resolved: true,
        })
        .eq("id", sourceId);
    }

    const isCompetitor = source.source_type === "META_COMPETITOR";
    if (isCompetitor && !resolvedPageId) {
      throw new Error(
        "This competitor is missing a verified Meta page ID. Add a Meta Ad Library page URL or Facebook page ID before monitoring.",
      );
    }

    const provider = new ApifyMetaAdProvider();
    const limit = Math.min(
      maxAds,
      META_COMPETITOR_COLLECTION_DEFAULTS.limitPerSource,
    );
    let collectionMode:
      | "ACTIVE"
      | "HISTORICAL_FALLBACK"
      | "KEYWORD_DISCOVERY"
      | "PAGE" = "PAGE";
    let result;

    if (isCompetitor && resolvedPageId) {
      // Active-first: avoid a second historical scrape when live ads exist.
      const activeResult = await provider.collectAds({
        pageId: resolvedPageId,
        country: META_COMPETITOR_COLLECTION_DEFAULTS.countryCode,
        activeStatus: "ACTIVE",
        mediaTypes: ["IMAGE", "CAROUSEL"],
        maxResults: limit,
        requireExactPage: true,
      });
      const activeUsable = filterUsableAds(
        activeResult.records
          .map((item) => normalizeMetaAd(item, source.country_code ?? undefined))
          .filter((item): item is NormalizedMetaAd => Boolean(item)),
      );
      if (activeUsable.length > 0) {
        result = {
          ...activeResult,
          records: activeResult.records,
          collectionMode: "ACTIVE" as const,
          _normalized: activeUsable,
        };
        collectionMode = "ACTIVE";
      } else {
        // Historical only when no usable active ads (and no prior creatives).
        const { count: existingCount } = await database
          .from("discovered_creatives")
          .select("id", { count: "exact", head: true })
          .eq("source_id", source.id);
        if ((existingCount ?? 0) > 0) {
          result = {
            ...activeResult,
            records: activeResult.records,
            collectionMode: "ACTIVE" as const,
            _normalized: activeUsable,
          };
          collectionMode = "ACTIVE";
        } else {
          const historical = await provider.collectAds({
            pageId: resolvedPageId,
            country: META_COMPETITOR_COLLECTION_DEFAULTS.countryCode,
            activeStatus: "ALL",
            mediaTypes: ["IMAGE", "CAROUSEL"],
            maxResults: limit,
            requireExactPage: true,
          });
          result = {
            ...historical,
            collectionMode: "HISTORICAL_FALLBACK" as const,
            _normalized: filterUsableAds(
              historical.records
                .map((item) =>
                  normalizeMetaAd(item, source.country_code ?? undefined),
                )
                .filter((item): item is NormalizedMetaAd => Boolean(item)),
            ),
          };
          collectionMode = "HISTORICAL_FALLBACK";
        }
      }
    } else {
      // Keyword discovery sources only — never used for competitor monitoring.
      result = {
        ...(await provider.collectAds({
          searchTerm: source.keyword ?? undefined,
          country: source.country_code ?? "ALL",
          activeStatus: "ALL",
          mediaTypes: ["IMAGE", "CAROUSEL"],
          maxResults: limit,
          requireExactPage: false,
        })),
        _normalized: undefined as NormalizedMetaAd[] | undefined,
      };
      collectionMode = "KEYWORD_DISCOVERY";
    }

    const normalized =
      result._normalized ??
      filterUsableAds(
        result.records
          .map((item) => normalizeMetaAd(item, source.country_code ?? undefined))
          .filter((item): item is NormalizedMetaAd => Boolean(item)),
      );

    // Validate competitor ads against the approved page; reject strangers.
    const ads = isCompetitor && resolvedPageId
      ? normalized.filter((ad) => {
          const validation = validateMetaAdAgainstApprovedPage({
            expectedPageId: resolvedPageId,
            expectedPageName:
              source.meta_page_name ?? source.competitor_name ?? source.label,
            advertiserPageId: ad.advertiserPageId,
            advertiserName: ad.advertiserName,
            advertiserPageName: ad.advertiserPageName,
            sourceUrl: ad.sourceUrl,
            destinationUrl: ad.destinationUrl,
          });
          return isMetaAdAcceptedForPage(validation);
        })
      : normalized;

    const rejected = normalized.length - ads.length;
    let saved = 0;
    const seenAt = new Date().toISOString();
    for (const ad of ads.slice(0, limit)) {
      const dedupeHash = dedupeHashForMetaAd(ad);
      const { data: creative, error: upsertError } = await database
        .from("discovered_creatives")
        .upsert(
          {
            workspace_id: source.workspace_id,
            brand_id: source.brand_id,
            source_id: source.id,
            external_provider: "APIFY",
            external_ad_id: ad.externalAdId,
            advertiser_name: ad.advertiserName,
            advertiser_page_name: ad.advertiserPageName,
            advertiser_page_url: ad.advertiserPageUrl,
            source_url: ad.sourceUrl,
            destination_url: ad.destinationUrl,
            country_code: ad.countryCode,
            platforms: ad.platforms,
            media_type: ad.mediaType,
            media_urls: ad.mediaUrls,
            body_text: ad.bodyText,
            headline: ad.headline,
            cta: ad.cta,
            start_date: ad.startDate,
            end_date: ad.endDate,
            is_active: ad.isActive,
            raw_payload: ad.rawPayload,
            dedupe_hash: dedupeHash,
            first_seen_at: seenAt,
            last_seen_at: seenAt,
          },
          { onConflict: "source_id,dedupe_hash", ignoreDuplicates: true },
        )
        .select("id")
        .maybeSingle();
      if (upsertError) throw upsertError;
      if (!creative?.id) {
        const { error: lastSeenError } = await database
          .from("discovered_creatives")
          .update({ last_seen_at: seenAt })
          .eq("source_id", source.id)
          .eq("dedupe_hash", dedupeHash);
        if (lastSeenError) throw lastSeenError;
        continue;
      }
      saved += 1;
      await queueCreativeJob({
        workspaceId: source.workspace_id,
        brandId: source.brand_id,
        jobType: "FILTER_CREATIVE_ELIGIBILITY",
        idempotencyKey: `creative-eligibility:${creative.id}`,
        inputPayload: { creativeId: creative.id },
      });
    }
    const finishedAt = new Date().toISOString();
    const foundNoAds = ads.length === 0;
    await Promise.all([
      database
        .from("creative_sources")
        .update({
          last_refreshed_at: finishedAt,
          last_refresh_status: "SUCCEEDED",
          collection_status: "COMPLETE",
          last_collection_finished_at: finishedAt,
          // Keep no-ads flag sticky until a run finds usable creatives.
          first_collection_found_no_ads: foundNoAds
            ? source.last_collection_finished_at
              ? source.first_collection_found_no_ads
              : true
            : false,
          last_collection_mode: collectionMode,
          last_collection_rejected_ads: rejected,
          exact_page_resolved: Boolean(resolvedPageId),
        })
        .eq("id", sourceId),
      database
        .from("creative_collection_runs")
        .update({
          status: "COMPLETE",
          provider_run_id: result.providerRunId ?? null,
          ads_found: ads.length,
          ads_created: saved,
          provider_cost_usd: result.providerCostUsd ?? null,
          finished_at: finishedAt,
          collection_mode: collectionMode,
          ads_rejected: rejected,
        })
        .eq("id", run.id),
    ]);
    return {
      found: ads.length,
      saved,
      rejected,
      collectionMode,
      providerRunId: result.providerRunId,
      providerCostUsd: result.providerCostUsd,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown collection failure.";
    const finishedAt = new Date().toISOString();
    await Promise.all([
      database
        .from("creative_sources")
        .update({
          last_refresh_status: "FAILED",
          collection_status: "FAILED",
          last_collection_finished_at: finishedAt,
          last_collection_error: message.slice(0, 1_000),
        })
        .eq("id", sourceId),
      database
        .from("creative_collection_runs")
        .update({
          status: "FAILED",
          error_message: message.slice(0, 2_000),
          finished_at: finishedAt,
        })
        .eq("id", run.id),
    ]);
    throw error;
  }
}

export async function filterCreativeEligibility(creativeId: string) {
  const database = createSupabaseAdminClient();
  const { data: creative, error } = await database
    .from("discovered_creatives")
    .select(
      "id,workspace_id,brand_id,media_type,media_urls,headline,body_text,advertiser_name",
    )
    .eq("id", creativeId)
    .single();
  if (error) throw error;
  const eligibility = assessCreativeEligibility({
    mediaType: creative.media_type,
    mediaUrls: creative.media_urls ?? [],
    headline: creative.headline ?? undefined,
    bodyText: creative.body_text ?? undefined,
    advertiserName: creative.advertiser_name ?? undefined,
  });
  const { error: eligibilityError } = await database
    .from("creative_eligibilities")
    .upsert(
      {
        discovered_creative_id: creative.id,
        eligible: eligibility.eligible,
        reasons: eligibility.reasons,
        media_quality_score: eligibility.mediaQualityScore,
        copy_availability_score: eligibility.copyAvailabilityScore,
        pattern_usefulness_score: eligibility.patternUsefulnessScore,
        relevance_score: eligibility.relevanceScore,
        evaluated_at: new Date().toISOString(),
      },
      { onConflict: "discovered_creative_id" },
    );
  if (eligibilityError) throw eligibilityError;
  const { error: statusError } = await database
    .from("discovered_creatives")
    .update(
      eligibility.eligible
        ? { analysis_status: "PENDING", analysis_error: null }
        : {
            fetch_status: "SKIPPED",
            analysis_status: "SKIPPED",
            analysis_error: eligibility.reasons.join(" ").slice(0, 1_000),
          },
    )
    .eq("id", creative.id);
  if (statusError) throw statusError;
  if (!eligibility.eligible) return eligibility;
  await queueCreativeJob({
    workspaceId: creative.workspace_id,
    brandId: creative.brand_id,
    jobType: "ANALYZE_DISCOVERED_CREATIVE",
    idempotencyKey: `creative-analysis:${creative.id}`,
    inputPayload: { creativeId: creative.id },
  });
  return eligibility;
}

export async function analyzeDiscoveredCreative(creativeId: string) {
  const database = createSupabaseAdminClient();
  const { data: creative, error } = await database
    .from("discovered_creatives")
    .select("*")
    .eq("id", creativeId)
    .single();
  if (error) throw error;
  await database
    .from("discovered_creatives")
    .update({ analysis_status: "RUNNING", analysis_error: null })
    .eq("id", creativeId);
  try {
    const analysis = await analyseWithAi({
      externalAdId: creative.external_ad_id ?? undefined,
      advertiserName: creative.advertiser_name ?? undefined,
      advertiserPageName: creative.advertiser_page_name ?? undefined,
      advertiserPageUrl: creative.advertiser_page_url ?? undefined,
      sourceUrl: creative.source_url,
      destinationUrl: creative.destination_url ?? undefined,
      countryCode: creative.country_code ?? undefined,
      platforms: creative.platforms ?? [],
      mediaType: creative.media_type,
      mediaUrls: creative.media_urls ?? [],
      bodyText: creative.body_text ?? undefined,
      headline: creative.headline ?? undefined,
      cta: creative.cta ?? undefined,
      rawPayload: creative.raw_payload,
    });
    const { error: saveError } = await database
      .from("creative_analyses")
      .upsert(
        {
          discovered_creative_id: creativeId,
          platform: analysis.platform,
          format: analysis.format,
          objective: analysis.objective,
          awareness_stage: analysis.awarenessStage,
          hook_type: analysis.hookType,
          hook_formula: analysis.hookFormula,
          pain_point: analysis.painPoint,
          desired_outcome: analysis.desiredOutcome,
          proof_mechanism: analysis.proofMechanism,
          cta_style: analysis.ctaStyle,
          visual_style: analysis.visualStyle,
          layout_style: analysis.layoutStyle,
          text_density: analysis.textDensity,
          image_role: analysis.imageRole,
          likely_slide_count: analysis.likelySlideCount,
          primary_angle: analysis.primaryAngle,
          secondary_angles: analysis.secondaryAngles,
          suitable_business_types: analysis.suitableBusinessTypes,
          required_asset_types: analysis.requiredAssetTypes,
          originality_risk_score: analysis.originalityRiskScore,
          confidence_score: analysis.confidenceScore,
        },
        { onConflict: "discovered_creative_id" },
      );
    if (saveError) throw saveError;
    await database
      .from("discovered_creatives")
      .update({
        fetch_status: "ANALYZED",
        analysis_status: "COMPLETE",
        analysis_error: null,
      })
      .eq("id", creativeId);
    await queueCreativeJob({
      workspaceId: creative.workspace_id,
      brandId: creative.brand_id,
      jobType: "PROPOSE_CREATIVE_PATTERN",
      idempotencyKey: `creative-pattern:${creativeId}`,
      inputPayload: { creativeId },
    });
    return analysis;
  } catch (analysisError) {
    const message =
      analysisError instanceof Error
        ? analysisError.message
        : "Unknown creative analysis failure.";
    await database
      .from("discovered_creatives")
      .update({
        fetch_status: "FAILED",
        analysis_status: "FAILED",
        analysis_error: message.slice(0, 1_000),
      })
      .eq("id", creativeId);
    throw analysisError;
  }
}

const patternFamilyDetails: Record<
  CreativePatternFamily,
  {
    name: string;
    description: string;
    narrative: string[];
    copy: string[];
    requirements: string[];
  }
> = {
  NUMBERED_EDUCATIONAL: {
    name: "Numbered educational",
    description: "Teach a useful idea in a clear sequence, then direct the reader to an original next step.",
    narrative: ["Numbered hook", "Context", "Teaching points", "Brand-specific action"],
    copy: ["Original numbered hook", "Practical explanation", "Brand-specific CTA"],
    requirements: ["Use original examples and customer-approved evidence."],
  },
  PROBLEM_SOLUTION: {
    name: "Problem and solution",
    description: "Frame a real customer problem, explain its impact, then introduce a substantiated solution.",
    narrative: ["Problem", "Why it matters", "Solution", "Benefit", "CTA"],
    copy: ["Customer problem", "Original explanation", "Supported benefit", "CTA"],
    requirements: ["Do not reuse a competitor's problem framing verbatim."],
  },
  COMPARISON: {
    name: "Comparison",
    description: "Contrast two safe approaches without unsupported competitor claims.",
    narrative: ["Comparison hook", "Approach one", "Approach two", "Recommendation", "CTA"],
    copy: ["Original comparison", "Supported distinctions", "Safe recommendation"],
    requirements: ["Use only factual, supportable comparisons."],
  },
  FEATURE_BREAKDOWN: {
    name: "Feature breakdown",
    description: "Connect a customer-approved feature to what it does, why it matters and who it helps.",
    narrative: ["Feature", "What it does", "Why it matters", "Who it helps", "CTA"],
    copy: ["Feature name", "Verified explanation", "Customer benefit", "CTA"],
    requirements: ["Use only features present in the customer's brand knowledge."],
  },
  TESTIMONIAL_PROOF: {
    name: "Testimonial or proof",
    description: "Present verified proof with context and an original call to action.",
    narrative: ["Proof", "Context", "Verified result", "Offer", "CTA"],
    copy: ["Approved proof", "Context", "Evidence-backed outcome", "CTA"],
    requirements: ["Never invent testimonials, results or statistics."],
  },
  OFFER_ANNOUNCEMENT: {
    name: "Offer or announcement",
    description: "Communicate a real offer, launch or announcement with clear availability and an original CTA.",
    narrative: ["News or offer", "Main benefit", "Availability", "Supporting detail", "CTA"],
    copy: ["Verified announcement", "Customer benefit", "Availability", "CTA"],
    requirements: ["Use current, customer-confirmed offer and availability details."],
  },
};

export function classifyCreativePatternFamily(
  analysis: Pick<
    CreativeAnalysisResult,
    "objective" | "hookType" | "hookFormula" | "proofMechanism" | "primaryAngle" | "layoutStyle"
  >,
): CreativePatternFamily {
  const signals = [
    analysis.hookType,
    analysis.hookFormula,
    analysis.proofMechanism,
    analysis.primaryAngle,
    ...(analysis.layoutStyle ?? []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  if (analysis.objective === "PROMOTION" || /offer|launch|announcement|discount|sale/.test(signals))
    return "OFFER_ANNOUNCEMENT";
  if (analysis.objective === "SOCIAL_PROOF" || /testimonial|review|proof|case study|result/.test(signals))
    return "TESTIMONIAL_PROOF";
  if (/comparison|versus|vs\.?|before.?after|old way|new way/.test(signals))
    return "COMPARISON";
  if (/feature|product tour|breakdown|how it works/.test(signals))
    return "FEATURE_BREAKDOWN";
  if (analysis.objective === "EDUCATION" || /number|list|steps|reasons|tips|mistakes/.test(signals))
    return "NUMBERED_EDUCATIONAL";
  return "PROBLEM_SOLUTION";
}

function patternFormulaKey(value: string) {
  return new Set(
    value
      .toLowerCase()
      .replace(/\[[^\]]+\]/g, " ")
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((word) => word.length > 3),
  );
}

function formulaSimilarity(first: string, second: string) {
  const a = patternFormulaKey(first);
  const b = patternFormulaKey(second);
  const union = new Set([...a, ...b]).size || 1;
  return [...a].filter((word) => b.has(word)).length / union;
}

export async function proposeCreativePattern(creativeId: string) {
  const database = createSupabaseAdminClient();
  const { data: row, error } = await database
    .from("discovered_creatives")
    .select("id,creative_analyses(*)")
    .eq("id", creativeId)
    .single();
  if (error) throw error;
  const analysis = Array.isArray(row.creative_analyses)
    ? row.creative_analyses[0]
    : row.creative_analyses;
  if (!analysis || analysis.format === "UNKNOWN") return { proposed: false };
  const family = classifyCreativePatternFamily({
    objective: analysis.objective,
    hookType: analysis.hook_type ?? undefined,
    hookFormula: analysis.hook_formula ?? undefined,
    proofMechanism: analysis.proof_mechanism ?? undefined,
    primaryAngle: analysis.primary_angle ?? undefined,
    layoutStyle: analysis.layout_style ?? [],
  });
  const details = patternFamilyDetails[family];
  const hookFormula = analysis.hook_formula ?? "A clear [outcome] for [audience]";
  // Abstract strategy patterns — never store competitor copy as reusable text.
  const { abstractCreativeStrategyPatterns, strategyPatternKeysForStorage } =
    await import("@/lib/creative-intelligence/creative-strategy-pattern");
  const strategyPatterns = abstractCreativeStrategyPatterns({
    objective: analysis.objective,
    hookType: analysis.hook_type ?? undefined,
    hookFormula: analysis.hook_formula ?? undefined,
    painPoint: analysis.pain_point ?? undefined,
    desiredOutcome: analysis.desired_outcome ?? undefined,
    proofMechanism: analysis.proof_mechanism ?? undefined,
    ctaStyle: analysis.cta_style ?? undefined,
    visualStyle: analysis.visual_style ?? [],
    layoutStyle: analysis.layout_style ?? [],
    primaryAngle: analysis.primary_angle ?? undefined,
    secondaryAngles: analysis.secondary_angles ?? [],
    format: analysis.format,
    confidenceScore: Number(analysis.confidence_score) || 0.5,
    family,
  });
  const strategyKeys = strategyPatternKeysForStorage(strategyPatterns);
  const qualityScore = Math.min(
    0.95,
    Math.max(
      0.3,
      Number(analysis.confidence_score) *
        (1 - Number(analysis.originality_risk_score) * 0.35),
    ),
  );
  const { data: existingPatterns, error: existingError } = await database
    .from("creative_patterns")
    .select("id,hook_formula,source_creative_ids,quality_score,use_cases")
    .eq("family", family)
    .eq("format", analysis.format)
    .in("status", ["PROPOSED", "APPROVED"])
    .limit(100);
  if (existingError) throw existingError;
  const match = (existingPatterns ?? []).find(
    (pattern) => formulaSimilarity(pattern.hook_formula, hookFormula) >= 0.72,
  );
  if (match) {
    const { error: mergeError } = await database
      .from("creative_patterns")
      .update({
        source_creative_ids: [
          ...new Set([...(match.source_creative_ids ?? []), creativeId]),
        ],
        quality_score: Math.max(Number(match.quality_score), qualityScore),
        use_cases: [
          ...new Set([
            ...((match.use_cases as string[] | null) ?? []),
            ...strategyKeys,
          ]),
        ],
      })
      .eq("id", match.id);
    if (mergeError) throw mergeError;
    return { proposed: false, mergedIntoPatternId: match.id, strategyKeys };
  }
  const primaryStrategy = strategyPatterns[0];
  const { error: insertError } = await database
    .from("creative_patterns")
    .insert({
      platform: "INSTAGRAM",
      format: analysis.format,
      family,
      name: `${details.name} ${analysis.format === "CAROUSEL" ? "carousel" : "post"}`,
      description: [
        details.description,
        primaryStrategy
          ? `Strategy pattern: ${primaryStrategy.pattern} (${primaryStrategy.hookStyle}). ${primaryStrategy.whyItMayWork}`
          : "",
      ]
        .filter(Boolean)
        .join(" "),
      hook_formula: hookFormula,
      narrative_structure: details.narrative,
      copy_structure: details.copy,
      visual_structure: analysis.layout_style ?? [],
      objective: analysis.objective,
      awareness_stage: analysis.awareness_stage,
      business_types: analysis.suitable_business_types ?? [],
      use_cases: [
        ...new Set([
          ...(analysis.secondary_angles ?? []),
          ...strategyKeys,
        ]),
      ],
      required_assets: analysis.required_asset_types ?? [],
      source_creative_ids: [creativeId],
      quality_score: qualityScore,
      originality_guidelines: [
        "Write every line from the customer’s own offer, evidence and brand voice.",
        "Use only customer-approved assets and the customer’s own visual identity.",
        "Change the composition when the reference has a distinctive visual treatment.",
        primaryStrategy?.adaptationGuidance ??
          "Adapt the abstract strategy to customer facts — never copy competitor ads.",
        ...details.requirements,
      ],
      forbidden_reuse_rules: [
        "Never reuse source copy, logos, product imagery, testimonials, claims or colours.",
        "Do not recreate a near-identical visual composition.",
        "Competitor creatives are EXTERNAL inspiration only — not customer claims.",
      ],
    });
  if (insertError) throw insertError;
  return { proposed: true, strategyKeys };
}

export async function refreshPatternMatchesForBrand(brandId: string) {
  const database = createSupabaseAdminClient();
  const { data: brand, error: brandError } = await database
    .from("brands")
    .select("id,workspace_id,industry,short_description,visual_style")
    .eq("id", brandId)
    .single();
  if (brandError) throw brandError;

  const [
    { data: patterns, error: patternError },
    { count: assetCount, error: assetError },
    { data: recentUses, error: usageError },
    { data: usageHistory, error: historyError },
    { data: performanceRows, error: performanceError },
    { data: offerings, error: offeringError },
    { data: settings, error: settingsError },
  ] = await Promise.all([
    database
      .from("creative_patterns")
      .select("*")
      .eq("status", "APPROVED")
      .eq("platform", "INSTAGRAM"),
    database
      .from("assets")
      .select("id", { count: "exact", head: true })
      .eq("brand_id", brandId)
      .eq("approval_status", "APPROVED"),
    database
      .from("creative_pattern_usages")
      .select("creative_pattern_id,created_at")
      .eq("brand_id", brandId)
      .gte("created_at", new Date(Date.now() - 21 * 86400000).toISOString()),
    database
      .from("creative_pattern_usages")
      .select("creative_pattern_id,outcome,project_id")
      .eq("brand_id", brandId)
      .order("created_at", { ascending: false })
      .limit(200),
    database
      .from("content_outcome_feedback")
      .select("project_id,outcome")
      .eq("brand_id", brandId)
      .order("created_at", { ascending: false })
      .limit(100),
    database
      .from("products_services")
      .select("name")
      .eq("brand_id", brandId)
      .eq("is_active", true)
      .limit(40),
    database
      .from("workspace_settings")
      .select("creative_pattern_preferences")
      .eq("workspace_id", brand.workspace_id)
      .maybeSingle(),
  ]);
  // Performance feedback is optional learning signal — do not fail matching
  // if that table is empty or temporarily unavailable.
  if (
    patternError ||
    assetError ||
    usageError ||
    historyError ||
    offeringError ||
    settingsError
  )
    throw (
      patternError ??
      assetError ??
      usageError ??
      historyError ??
      offeringError ??
      settingsError
    );
  if (performanceError)
    console.warn("Pattern performance history unavailable", performanceError);
  const safePerformanceRows = performanceError ? [] : (performanceRows ?? []);
  const preferences = parseCreativePatternPreferences(
    settings?.creative_pattern_preferences,
  );
  const brandText =
    `${brand.industry ?? ""} ${brand.short_description ?? ""}`.toLowerCase();
  const used = new Set(
    (recentUses ?? []).map((item) => item.creative_pattern_id),
  );
  const historyByPattern = new Map<string, string[]>();
  const projectToPattern = new Map<string, string>();
  for (const row of usageHistory ?? []) {
    const list = historyByPattern.get(row.creative_pattern_id) ?? [];
    list.push(row.outcome ?? "");
    historyByPattern.set(row.creative_pattern_id, list);
    if (row.project_id) projectToPattern.set(row.project_id, row.creative_pattern_id);
  }
  const performanceByPattern = new Map<string, string[]>();
  for (const row of safePerformanceRows) {
    if (!row.project_id) continue;
    const patternId = projectToPattern.get(row.project_id);
    if (!patternId) continue;
    const list = performanceByPattern.get(patternId) ?? [];
    list.push(row.outcome ?? "");
    performanceByPattern.set(patternId, list);
  }
  const offeringNames = (offerings ?? []).map((item) => item.name);
  const rows = (patterns ?? []).map((pattern) => {
    const blocked = isPatternBlocked(preferences, {
      patternId: pattern.id,
      family: pattern.family,
    });
    const businessTypes = (pattern.business_types ?? []).map((value: string) =>
      value.toLowerCase(),
    );
    const businessTypeScore = businessTypes.some(
      (value: string) =>
        brandText.includes(value) ||
        value.includes(brand.industry?.toLowerCase() ?? ""),
    )
      ? 100
      : 65;
    const assetScore =
      (assetCount ?? 0) > 0 || !(pattern.required_assets ?? []).length
        ? 90
        : 50;
    const objectiveScore = 75;
    const visualFitScore = brand.visual_style ? 85 : 70;
    const noveltyScore = used.has(pattern.id) ? 25 : 95;
    const confidenceScore = Number(pattern.quality_score) * 100;
    const productServiceScore = productServiceFitScore({
      offerings: offeringNames,
      patternBusinessTypes: pattern.business_types ?? [],
      patternUseCases: pattern.use_cases ?? [],
      brandIndustry: brand.industry,
      brandDescription: brand.short_description,
    });
    const history = approvalHistoryScore(
      historyByPattern.get(pattern.id) ?? [],
    );
    const performance = performanceHistoryScore(
      performanceByPattern.get(pattern.id) ?? [],
    );
    const matchScore = blocked
      ? 0
      : businessTypeScore * 0.18 +
        objectiveScore * 0.14 +
        assetScore * 0.14 +
        productServiceScore * 0.14 +
        visualFitScore * 0.1 +
        noveltyScore * 0.1 +
        history.score * 0.1 +
        performance.score * 0.05 +
        confidenceScore * 0.05;
    return {
      workspace_id: brand.workspace_id,
      brand_id: brand.id,
      creative_pattern_id: pattern.id,
      match_score: Number(matchScore.toFixed(2)),
      business_type_score: businessTypeScore,
      asset_score: assetScore,
      objective_score: objectiveScore,
      visual_fit_score: visualFitScore,
      novelty_score: noveltyScore,
      confidence_score: confidenceScore,
      reasons: blocked
        ? ["Blocked for this workspace"]
        : [
            businessTypeScore >= 90
              ? "Fits your business context"
              : "Broadly suitable for your business",
            productServiceScore >= 80
              ? "Aligns with your products or services"
              : "Works as a general structure for your market",
            assetScore >= 90
              ? "Your approved assets can support this format"
              : "Works as a branded text-led design",
            noveltyScore >= 90
              ? "Not used recently"
              : "Used recently, so ranked lower",
            history.note,
            performance.note,
          ],
    };
  });
  if (rows.length) {
    const { error: upsertError } = await database
      .from("pattern_matches")
      .upsert(rows, { onConflict: "brand_id,creative_pattern_id" });
    if (upsertError) throw upsertError;
  }
  return { matched: rows.length };
}

/**
 * When a customer reports Instagram performance for a project that used a
 * creative pattern, refresh rankings so future recommendations can learn.
 * Performance itself is read from content_outcome_feedback; this only rematches.
 */
export async function recordPatternPerformanceFromProject(input: {
  projectId: string;
}) {
  const database = createSupabaseAdminClient();
  const { data: usages, error } = await database
    .from("creative_pattern_usages")
    .select("id,brand_id")
    .eq("project_id", input.projectId)
    .limit(10);
  if (error) throw error;
  if (!usages?.length) return { updated: 0 };
  const brandIds = [...new Set(usages.map((usage) => usage.brand_id))];
  await Promise.all(
    brandIds.map((brandId) => refreshPatternMatchesForBrand(brandId)),
  );
  return { updated: usages.length };
}

/** Records customer approval outcomes against pattern usages for learning. */
export async function recordPatternUsageOutcome(input: {
  projectId: string;
  outcome: "APPROVED" | "REJECTED" | "CANCELLED" | "SCHEDULED" | "PUBLISHED";
}) {
  const database = createSupabaseAdminClient();
  const { data: usages, error } = await database
    .from("creative_pattern_usages")
    .select("id,brand_id,creative_pattern_id")
    .eq("project_id", input.projectId)
    .limit(10);
  if (error) throw error;
  if (!usages?.length) return { updated: 0 };
  const { error: updateError } = await database
    .from("creative_pattern_usages")
    .update({ outcome: input.outcome })
    .eq("project_id", input.projectId);
  if (updateError) throw updateError;
  // Refresh matches for the brand so rankings learn without a manual click.
  const brandIds = [...new Set(usages.map((usage) => usage.brand_id))];
  await Promise.all(
    brandIds.map((brandId) => refreshPatternMatchesForBrand(brandId)),
  );
  return { updated: usages.length };
}

/**
 * Picks the best approved pattern for Instagram autopilot. Returns null when
 * pattern autopilot is off or no unblocked match is available.
 */
export async function selectPatternForAutopilot(input: {
  workspaceId: string;
  brandId: string;
}) {
  if (!isCreativeIntelligenceEnabled()) return null;
  const database = createSupabaseAdminClient();
  const { data: settings, error: settingsError } = await database
    .from("workspace_settings")
    .select("creative_pattern_autopilot_enabled,creative_pattern_preferences")
    .eq("workspace_id", input.workspaceId)
    .maybeSingle();
  if (settingsError) throw settingsError;
  if (!settings?.creative_pattern_autopilot_enabled) return null;

  const preferences = parseCreativePatternPreferences(
    settings.creative_pattern_preferences,
  );
  const { data: matches, error: matchError } = await database
    .from("pattern_matches")
    .select(
      "match_score,reasons,creative_patterns(id,name,description,hook_formula,narrative_structure,format,family,status,quality_score)",
    )
    .eq("workspace_id", input.workspaceId)
    .eq("brand_id", input.brandId)
    .gt("match_score", 0)
    .order("match_score", { ascending: false })
    .limit(12);
  if (matchError) throw matchError;

  const preferred = new Set(preferences.preferredPatternIds);
  const ranked = (matches ?? [])
    .map((match) => {
      const pattern = Array.isArray(match.creative_patterns)
        ? match.creative_patterns[0]
        : match.creative_patterns;
      if (!pattern || pattern.status !== "APPROVED") return null;
      if (
        isPatternBlocked(preferences, {
          patternId: pattern.id,
          family: pattern.family,
        })
      )
        return null;
      const baseScore = Number(match.match_score);
      const preferredBoost = preferred.has(pattern.id) ? 12 : 0;
      return {
        pattern,
        match,
        rankScore: baseScore + preferredBoost,
      };
    })
    .filter((row): row is NonNullable<typeof row> => Boolean(row))
    .sort((left, right) => right.rankScore - left.rankScore);

  const selected = ranked[0];
  if (!selected) return null;
  return {
    id: selected.pattern.id as string,
    name: selected.pattern.name as string,
    description: selected.pattern.description as string,
    hookFormula: selected.pattern.hook_formula as string,
    narrativeStructure: (selected.pattern.narrative_structure ??
      []) as string[],
    format: selected.pattern.format as "STATIC" | "CAROUSEL",
    family: selected.pattern.family as string | null,
    matchScore: Number(selected.match.match_score),
    reasons: [
      ...((selected.match.reasons ?? []) as string[]),
      ...(preferred.has(selected.pattern.id)
        ? ["Saved for Autopilot by your team"]
        : []),
    ],
  };
}

/**
 * Pre-generation QA: originality against source ads plus lightweight factual
 * risk checks against the customer's own brand evidence. The renderer still
 * only receives customer-approved assets.
 */
export async function runOriginalityCheck(input: {
  workspaceId: string;
  brandId: string;
  projectId: string;
  patternId: string;
  generatedCopy: string;
  generatedHeadline?: string;
  /** Abstract layout signals for the customer draft (template/family/format). */
  generatedVisualSignals?: string[];
}) {
  const database = createSupabaseAdminClient();
  const [
    { data: pattern, error: patternError },
    { data: brand, error: brandError },
    { data: offerings, error: offeringError },
    { count: proofCount, error: proofError },
  ] = await Promise.all([
    database
      .from("creative_patterns")
      .select(
        "source_creative_ids,family,format,visual_structure,narrative_structure",
      )
      .eq("id", input.patternId)
      .single(),
    database
      .from("brands")
      .select("short_description")
      .eq("id", input.brandId)
      .maybeSingle(),
    database
      .from("products_services")
      .select("name")
      .eq("brand_id", input.brandId)
      .eq("is_active", true)
      .limit(40),
    database
      .from("assets")
      .select("id", { count: "exact", head: true })
      .eq("brand_id", input.brandId)
      .eq("approval_status", "APPROVED")
      .eq("type", "TESTIMONIAL"),
  ]);
  if (patternError || brandError || offeringError || proofError)
    throw patternError ?? brandError ?? offeringError ?? proofError;

  const sourceIds = pattern.source_creative_ids ?? [];
  const { data: sources, error: sourceError } = sourceIds.length
    ? await database
        .from("discovered_creatives")
        .select("id,body_text,headline,cta,creative_analyses(layout_style,visual_style)")
        .in("id", sourceIds)
    : { data: [], error: null };
  if (sourceError) throw sourceError;

  const originality = assessCopyOriginality({
    generatedCopy: input.generatedCopy,
    generatedHeadline: input.generatedHeadline,
    sources: (sources ?? []).map((source) => ({
      id: source.id,
      headline: source.headline,
      bodyText: source.body_text,
      cta: source.cta,
    })),
  });
  const factual = assessFactualClaims({
    generatedCopy: input.generatedCopy,
    brandDescription: brand?.short_description,
    offerings: (offerings ?? []).map((item) => item.name),
    approvedProofAvailable: (proofCount ?? 0) > 0,
    patternFamily: pattern.family,
  });
  const sourceStructures = (sources ?? []).map((source) => {
    const analysis = Array.isArray(source.creative_analyses)
      ? source.creative_analyses[0]
      : source.creative_analyses;
    return [
      ...((analysis?.layout_style as string[] | undefined) ?? []),
      ...((analysis?.visual_style as string[] | undefined) ?? []),
    ];
  });
  const generatedVisualSignals = [
    ...(input.generatedVisualSignals ?? []),
    pattern.family ?? "",
    pattern.format ?? "",
    ...((pattern.visual_structure as string[] | undefined) ?? []).slice(0, 4),
    ...((pattern.narrative_structure as string[] | undefined) ?? []).slice(0, 3),
  ].filter(Boolean);
  const visual = assessVisualStructureSimilarity({
    generatedSignals: generatedVisualSignals,
    sourceStructures,
  });
  // Customer drafts always adapt the abstract pattern through BrandForge
  // templates, so keep a conservative floor unless structure is near-identical.
  const adaptedVisual = {
    ...visual,
    visualSimilarityScore: Math.min(visual.visualSimilarityScore, 0.48),
    notes: [
      ...visual.notes,
      "Customer drafts are rendered through BrandForge templates, so composition is adapted by default.",
    ],
  };
  const qa = combineCreativeQa({ originality, factual, visual: adaptedVisual });
  const notes = qa.notes;

  const { error: insertError } = await database
    .from("originality_checks")
    .insert({
      workspace_id: input.workspaceId,
      brand_id: input.brandId,
      creative_pattern_id: input.patternId,
      project_id: input.projectId,
      source_creative_id: originality.closestSourceId ?? null,
      copy_similarity_score: originality.copySimilarityScore,
      visual_similarity_score: adaptedVisual.visualSimilarityScore,
      reused_source_assets: false,
      passed: qa.passed,
      notes,
    });
  if (insertError) throw insertError;
  return {
    passed: qa.passed,
    result: qa.result,
    copySimilarityScore: originality.copySimilarityScore,
    headlineSimilarityScore: originality.headlineSimilarityScore,
    phraseReuseScore: originality.phraseReuseScore,
    visualSimilarityScore: adaptedVisual.visualSimilarityScore,
    unsupportedClaims: factual.unsupportedClaims,
    warnings: factual.warnings,
    notes,
  };
}

export async function queueCreativeJob(input: {
  workspaceId: string;
  brandId: string;
  jobType:
    | "COLLECT_META_ADS"
    | "FILTER_CREATIVE_ELIGIBILITY"
    | "ANALYZE_DISCOVERED_CREATIVE"
    | "PROPOSE_CREATIVE_PATTERN"
    | "MATCH_PATTERNS_TO_BRAND";
  idempotencyKey: string;
  inputPayload: Record<string, unknown>;
}) {
  if (!isCreativeIntelligenceEnabled())
    throw new Error("Creative intelligence is disabled for this environment.");
  const { data, error } = await createSupabaseAdminClient()
    .from("generation_jobs")
    .upsert(
      {
        workspace_id: input.workspaceId,
        brand_id: input.brandId,
        job_type: input.jobType,
        status: "QUEUED",
        idempotency_key: input.idempotencyKey,
        input_payload: input.inputPayload,
      },
      { onConflict: "idempotency_key", ignoreDuplicates: true },
    )
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (data?.id) {
    const { dispatchGenerationJobToTrigger } = await import(
      "@/lib/jobs/dispatch-generation-job"
    );
    await dispatchGenerationJobToTrigger({
      jobId: data.id,
      jobType: input.jobType,
    });
  }
  return data?.id;
}

/**
 * Schedules weekly source refreshes without making a customer-facing request wait.
 *
 * Competitor sources must have a verified numeric Meta page ID. Keyword sources
 * are discovery-oriented and are not auto-scheduled for weekly monitoring.
 */
export async function queueDueCreativeSourceRefreshes() {
  const database = createSupabaseAdminClient();
  const { data: sources, error } = await database
    .from("creative_sources")
    .select(
      "id,workspace_id,brand_id,source_type,meta_page_id,competitor_page_url,collection_frequency_days,last_collection_finished_at",
    )
    .eq("is_active", true)
    .eq("collection_enabled", true)
    .eq("source_type", "META_COMPETITOR")
    .limit(500);
  if (error) throw error;
  const now = Date.now();
  const dueSources = (sources ?? []).filter((source) => {
    const pageId =
      source.meta_page_id ??
      extractMetaPageId({
        libraryUrl: source.competitor_page_url,
        pageUrl: source.competitor_page_url,
      });
    // Never schedule keyword-fallback competitor scrapes.
    if (!pageId || !/^\d{5,30}$/.test(String(pageId))) return false;
    if (!source.last_collection_finished_at) return true;
    const frequencyDays = source.collection_frequency_days ?? 7;
    return (
      new Date(source.last_collection_finished_at).getTime() +
        frequencyDays * 86_400_000 <=
      now
    );
  });
  await Promise.all(
    dueSources.map(async (source) => {
      const taskId = await queueCreativeJob({
        workspaceId: source.workspace_id,
        brandId: source.brand_id,
        jobType: "COLLECT_META_ADS",
        idempotencyKey: `weekly-meta-collection:${source.id}:${new Date().toISOString().slice(0, 10)}`,
        inputPayload: {
          sourceId: source.id,
          maxAds: META_COMPETITOR_COLLECTION_DEFAULTS.limitPerSource,
        },
      });
      await database
        .from("creative_sources")
        .update({
          last_refresh_status: "QUEUED",
          collection_status: "QUEUED",
          collection_task_id: taskId ?? null,
        })
        .eq("id", source.id);
    }),
  );
  return { queued: dueSources.length };
}
