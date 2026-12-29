import "server-only";

import crypto from "node:crypto";
import sharp from "sharp";
import { ApifyMetaAdProvider } from "@/lib/creative-intelligence/meta-ad-provider";
import { getServerEnvironment } from "@/lib/config/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  convertTemplateReferenceToBlueprint,
  saveConvertedBlueprintToSupabase,
} from "@/lib/templates/vision-blueprint-converter";

export type DailyHarvestIndustry = {
  industryHint:
    | "food_drink"
    | "cafe_bakery"
    | "salon_beauty"
    | "fitness_wellness"
    | "retail_florist"
    | "general";
  label: string;
  searchTerm: string;
};

/**
 * Rotates daily across diverse local & B2B industries so the reusable template
 * library builds balanced coverage across BrandForge's target customers.
 */
export const DAILY_HARVEST_INDUSTRIES: readonly DailyHarvestIndustry[] = [
  {
    industryHint: "cafe_bakery",
    label: "Specialty Coffee & Bakery",
    searchTerm: "specialty coffee bakery",
  },
  {
    industryHint: "food_drink",
    label: "Restaurants & Cocktail Bars",
    searchTerm: "restaurant cocktail bar menu",
  },
  {
    industryHint: "salon_beauty",
    label: "Hair Salons, Barbers & Beauty",
    searchTerm: "hair salon beauty clinic",
  },
  {
    industryHint: "fitness_wellness",
    label: "Pilates, Gym & Wellness Studios",
    searchTerm: "pilates fitness studio",
  },
  {
    industryHint: "retail_florist",
    label: "Florists, Boutiques & Gifts",
    searchTerm: "artisan florist boutique gifts",
  },
  {
    industryHint: "general",
    label: "SaaS & B2B Software",
    searchTerm: "saas software platform",
  },
  {
    industryHint: "salon_beauty",
    label: "Skincare & Aesthetics",
    searchTerm: "skincare aesthetics clinic",
  },
  {
    industryHint: "general",
    label: "Local Home & Trade Services",
    searchTerm: "local home renovation services",
  },
] as const;

export type HarvestConvertedItem = {
  referenceId: string;
  templateId: string;
  templateKey: string;
  name: string;
  family: string;
  industryHint: string;
  qualityScore: number;
  reusabilityScore: number;
  recommendedMode: "EDITABLE_JSON" | "AI_RECREATE";
  source: "meta_ad_library" | "existing_reference";
};

export type DailyAdTemplateHarvestResult = {
  industry: DailyHarvestIndustry;
  limit: number;
  harvestedFromMeta: number;
  metaNote: string | null;
  processedTotal: number;
  convertedCount: number;
  rejectedCount: number;
  failedCount: number;
  converted: HarvestConvertedItem[];
  rejected: Array<{ referenceId: string; qualityScore: number; reason: string }>;
  errors: string[];
};

function pickTodaysIndustry(override?: string | null): DailyHarvestIndustry {
  if (override?.trim()) {
    const lower = override.trim().toLowerCase();
    const match = DAILY_HARVEST_INDUSTRIES.find(
      (item) =>
        item.industryHint === lower ||
        item.label.toLowerCase().includes(lower) ||
        item.searchTerm.toLowerCase().includes(lower),
    );
    if (match) return match;
  }
  const dayOfYear = Math.floor(
    (Date.now() - new Date(new Date().getFullYear(), 0, 0).getTime()) /
      86_400_000,
  );
  return DAILY_HARVEST_INDUSTRIES[dayOfYear % DAILY_HARVEST_INDUSTRIES.length]!;
}

/**
 * Extracts image URLs from Apify `curious_coder/facebook-ads-library-scraper` records.
 */
function extractImageUrlsFromMetaRecords(records: unknown[]): string[] {
  const urls = new Set<string>();
  const addUrl = (val: unknown) => {
    if (typeof val === "string" && /^https?:\/\//i.test(val.trim())) {
      urls.add(val.trim());
    }
  };

  for (const record of records) {
    if (!record || typeof record !== "object") continue;
    const rec = record as Record<string, unknown>;
    const snapshot =
      rec.snapshot && typeof rec.snapshot === "object"
        ? (rec.snapshot as Record<string, unknown>)
        : rec;

    if (Array.isArray(snapshot.images)) {
      for (const img of snapshot.images) {
        if (img && typeof img === "object") {
          const i = img as Record<string, unknown>;
          addUrl(i.original_image_url ?? i.resized_image_url ?? i.url);
        }
      }
    }
    if (Array.isArray(snapshot.cards)) {
      for (const card of snapshot.cards) {
        if (card && typeof card === "object") {
          const c = card as Record<string, unknown>;
          addUrl(c.original_image_url ?? c.resized_image_url ?? c.image_url);
        }
      }
    }
    addUrl(rec.image_url ?? rec.creative_image_url ?? snapshot.image_url);
  }
  return Array.from(urls);
}

/**
 * Daily automated pipeline:
 * 1. Retrieves fresh active ads from Meta Ad Library (via Apify) for today's industry
 *    and saves deduped images into `template-references` storage + `public.template_references`.
 * 2. Fills any remaining slots up to `limit` (default 10) from unconverted rows in
 *    `public.template_references`.
 * 3. Runs Vision Blueprint conversion (`convertTemplateReferenceToBlueprint` +
 *    `saveConvertedBlueprintToSupabase`) so clean high-scoring layouts (`>= 68`)
 *    become immediately reusable templates in `public.templates`.
 */
export async function runDailyAdTemplateHarvest(options?: {
  limit?: number;
  source?: "both" | "references_only" | "meta_only";
  industry?: string | null;
  country?: string;
  minQualityScore?: number;
}): Promise<DailyAdTemplateHarvestResult> {
  const limit = Math.max(1, Math.min(options?.limit ?? 10, 20));
  const source = options?.source ?? "both";
  const minQualityScore = options?.minQualityScore ?? 68;
  const industry = pickTodaysIndustry(options?.industry);
  const country = (options?.country ?? "GB").toUpperCase();

  const database = createSupabaseAdminClient();
  const env = getServerEnvironment();
  const errors: string[] = [];
  let metaNote: string | null = null;

  const queue: Array<{
    id: string;
    industryHint: string;
    source: "meta_ad_library" | "existing_reference";
  }> = [];

  // 1. Optional Meta Ad Library harvest via Apify
  let harvestedFromMeta = 0;
  if (source !== "references_only") {
    if (!env.APIFY_TOKEN) {
      metaNote =
        "APIFY_TOKEN not configured; processing from existing template_references library.";
    } else {
      try {
        const provider = new ApifyMetaAdProvider();
        const collected = await provider.collectAds({
          searchTerm: industry.searchTerm,
          country,
          activeStatus: "ACTIVE",
          mediaTypes: ["IMAGE"],
          maxResults: Math.min(limit * 2, 20),
          requireExactPage: false,
        });
        const imageUrls = extractImageUrlsFromMetaRecords(collected.records);
        metaNote = `Fetched ${collected.records.length} Meta Ad Library records (${imageUrls.length} candidate images) for "${industry.searchTerm}".`;

        for (const imageUrl of imageUrls) {
          if (harvestedFromMeta >= limit) break;
          try {
            const resp = await fetch(imageUrl, {
              signal: AbortSignal.timeout(15_000),
            });
            if (!resp.ok) continue;
            const rawBuf = Buffer.from(await resp.arrayBuffer());
            if (rawBuf.byteLength < 12_000 || rawBuf.byteLength > 15_000_000) {
              continue;
            }
            const meta = await sharp(rawBuf).metadata();
            if (
              !meta.width ||
              !meta.height ||
              meta.width < 400 ||
              meta.height < 400
            ) {
              continue;
            }
            const jpegBuf = await sharp(rawBuf)
              .rotate()
              .resize({
                width: 1200,
                height: 1500,
                fit: "inside",
                withoutEnlargement: true,
              })
              .jpeg({ quality: 88 })
              .toBuffer();

            const sha = crypto
              .createHash("sha256")
              .update(jpegBuf)
              .digest("hex");
            const storagePath = `meta-harvest/${industry.industryHint}/${sha}.jpg`;

            // Skip if already stored
            const { data: existingRef } = await database
              .from("template_references")
              .select("id")
              .eq("storage_path", storagePath)
              .maybeSingle();
            if (existingRef?.id) continue;

            const { error: uploadError } = await database.storage
              .from("template-references")
              .upload(storagePath, jpegBuf, {
                contentType: "image/jpeg",
                upsert: true,
              });
            if (uploadError) continue;

            const { data: inserted, error: insertError } = await database
              .from("template_references")
              .insert({
                source_type: "META_AD_LIBRARY",
                source_label: `Meta Ad (${industry.label}) ${sha.slice(0, 10)}`,
                source_path: imageUrl.slice(0, 500),
                storage_path: storagePath,
                original_width: meta.width,
                original_height: meta.height,
                mime_type: "image/jpeg",
                industry_hint: industry.industryHint,
                status: "IMPORTED",
                quality_score: 0,
              })
              .select("id")
              .single();

            if (!insertError && inserted?.id) {
              harvestedFromMeta += 1;
              queue.push({
                id: inserted.id,
                industryHint: industry.industryHint,
                source: "meta_ad_library",
              });
            }
          } catch {
            // Skip single broken CDN URL and continue batch
          }
        }
      } catch (metaErr) {
        const msg =
          metaErr instanceof Error ? metaErr.message : "Meta harvest failed";
        errors.push(`Meta Ad Library harvest: ${msg}`);
        metaNote = `Meta Ad Library fetch failed (${msg}); falling back to existing template_references.`;
      }
    }
  }

  // 2. Fill remaining slots (up to `limit`) from existing unconverted `template_references`
  if (source !== "meta_only" && queue.length < limit) {
    const remaining = limit - queue.length;
    const queuedIds = new Set(queue.map((item) => item.id));
    const { data: refRows, error: refErr } = await database
      .from("template_references")
      .select("id,industry_hint,quality_score,status")
      .not("storage_path", "is", null)
      .not("status", "in", "(CONVERTED,REJECTED,ARCHIVED)")
      .order("quality_score", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(remaining + 10);

    if (refErr) {
      errors.push(`Query template_references: ${refErr.message}`);
    } else {
      for (const row of refRows ?? []) {
        if (queue.length >= limit) break;
        if (queuedIds.has(row.id)) continue;
        queue.push({
          id: row.id,
          industryHint: row.industry_hint || industry.industryHint,
          source: "existing_reference",
        });
      }
    }
  }

  // 3. Convert each reference into a reusable editable template in `public.templates`
  const converted: HarvestConvertedItem[] = [];
  const rejected: DailyAdTemplateHarvestResult["rejected"] = [];
  let failedCount = 0;

  for (const item of queue) {
    try {
      const { extraction } = await convertTemplateReferenceToBlueprint({
        templateReferenceId: item.id,
      });

      if (extraction.qualityScore < minQualityScore) {
        await database
          .from("template_references")
          .update({
            status: "REJECTED",
            quality_score: extraction.qualityScore,
            reusability_score: extraction.reusabilityScore,
            industry_hint: item.industryHint,
            notes: `Auto-rejected during batch conversion (score ${extraction.qualityScore} < ${minQualityScore}): ${extraction.modeRationale || extraction.description}`,
            updated_at: new Date().toISOString(),
          })
          .eq("id", item.id);
        rejected.push({
          referenceId: item.id,
          qualityScore: extraction.qualityScore,
          reason: extraction.modeRationale || "Below quality threshold",
        });
        continue;
      }

      const saved = await saveConvertedBlueprintToSupabase({
        extraction,
        templateReferenceId: item.id,
        status: "APPROVED",
      });

      // Persist industry hint on the source reference
      await database
        .from("template_references")
        .update({ industry_hint: item.industryHint })
        .eq("id", item.id);

      converted.push({
        referenceId: item.id,
        templateId: saved.templateId,
        templateKey: saved.templateKey,
        name: extraction.name,
        family: extraction.family,
        industryHint: item.industryHint,
        qualityScore: extraction.qualityScore,
        reusabilityScore: extraction.reusabilityScore,
        recommendedMode: extraction.recommendedMode,
        source: item.source,
      });
    } catch (convErr) {
      failedCount += 1;
      errors.push(
        `Ref ${item.id}: ${convErr instanceof Error ? convErr.message : "conversion failed"}`,
      );
    }
  }

  return {
    industry,
    limit,
    harvestedFromMeta,
    metaNote,
    processedTotal: queue.length,
    convertedCount: converted.length,
    rejectedCount: rejected.length,
    failedCount,
    converted,
    rejected,
    errors,
  };
}
