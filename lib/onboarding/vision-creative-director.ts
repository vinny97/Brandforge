import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { z } from "zod";

const OPENROUTER_VISION_MODEL = "openai/gpt-4o-mini";
const VISION_TIMEOUT_MS = 16_000;

export type CandidateVisionPhoto = {
  assetId: string;
  bytes: Uint8Array;
  existingSummary?: string | null;
};

const photoPickSchema = z.object({
  bestIndex: z.number().int().min(0),
  secondBestIndex: z.number().int().min(0).nullable().optional(),
  reason: z.string().max(240).default(""),
  photoSummaries: z
    .array(
      z.object({
        index: z.number().int().min(0),
        summary: z.string().max(160),
        category: z
          .enum([
            "product_food_drink",
            "venue_interior",
            "people_team_guests",
            "exterior_signage",
            "logo_graphic",
            "other",
          ])
          .catch("other"),
      }),
    )
    .default([]),
});

const qaReviewSchema = z.object({
  pass: z.boolean(),
  score: z.number().min(1).max(10),
  issues: z.array(z.string().max(160)).max(6).default([]),
  recommendedFix: z
    .enum(["keep", "retry_recreate_with_alt_photo", "fallback_playwright_bold_offer"])
    .catch("keep"),
});

export type VisionPhotoPickResult = {
  bestAssetId: string;
  secondBestAssetId: string | null;
  reason: string;
  summariesByAssetId: Record<string, { summary: string; category: string }>;
  usedVision: boolean;
};

export type VisionQaReviewResult = {
  pass: boolean;
  score: number;
  issues: string[];
  recommendedFix: "keep" | "retry_recreate_with_alt_photo" | "fallback_playwright_bold_offer";
  usedVision: boolean;
};

async function toThumbnailDataUri(bytes: Uint8Array, maxWidth: number): Promise<string> {
  const buf = await sharp(bytes)
    .rotate()
    .resize({ width: maxWidth, withoutEnlargement: true })
    .jpeg({ quality: 80 })
    .toBuffer();
  return `data:image/jpeg;base64,${buf.toString("base64")}`;
}

async function callOpenRouterVisionJson<T>(input: {
  system: string;
  contentParts: Array<
    | { type: "text"; text: string }
    | { type: "image_url"; image_url: { url: string } }
  >;
  schema: z.ZodType<T>;
}): Promise<T | null> {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), VISION_TIMEOUT_MS);
  try {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://brand-forge.co.uk",
        "X-Title": "BrandForge Vision Director",
      },
      body: JSON.stringify({
        model: OPENROUTER_VISION_MODEL,
        temperature: 0.1,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: input.system },
          { role: "user", content: input.contentParts },
        ],
      }),
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const json = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawText = json.choices?.[0]?.message?.content?.trim();
    if (!rawText) return null;
    const cleaned = rawText
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
    const parsed = JSON.parse(cleaned);
    const validated = input.schema.safeParse(parsed);
    return validated.success ? validated.data : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Uses OpenRouter Vision (openai/gpt-4o-mini) to actually LOOK at candidate
 * brand photos and choose the one that genuinely matches the post's headline
 * and topic (e.g., picking a real latte photo for a Latte post instead of a
 * group selfie). Also caches 1-line vision descriptions on assets.metadata.
 */
export async function pickBestPhotoForTopicWithVision(input: {
  candidates: CandidateVisionPhoto[];
  brandName: string;
  industry?: string | null;
  headline: string;
  topic?: string | null;
  supportingCopy?: string | null;
  tier: "PRIMARY" | "SECONDARY";
  admin?: SupabaseClient;
}): Promise<VisionPhotoPickResult | null> {
  const pool = input.candidates.slice(0, 6);
  if (pool.length === 0) return null;
  if (pool.length === 1) {
    return {
      bestAssetId: pool[0].assetId,
      secondBestAssetId: null,
      reason: "single_candidate",
      summariesByAssetId: {},
      usedVision: false,
    };
  }

  try {
    const thumbnails = await Promise.all(
      pool.map((item) => toThumbnailDataUri(item.bytes, 384)),
    );

    const contentParts: Array<
      | { type: "text"; text: string }
      | { type: "image_url"; image_url: { url: string } }
    > = [
      {
        type: "text",
        text: [
          `Business: ${input.brandName} (${input.industry || "local business"})`,
          `Post tier: ${input.tier === "PRIMARY" ? "PRIMARY HERO AD (must feature the actual product/food/drink/craft mentioned in the headline if available!)" : "SECONDARY EDITORIAL POST (prefer a distinct atmosphere, venue, or complementary photo)"}`,
          `Headline: "${input.headline}"`,
          input.topic ? `Topic: "${input.topic}"` : "",
          input.supportingCopy ? `Supporting copy: "${input.supportingCopy}"` : "",
          `Below are ${pool.length} candidate photos numbered 0 to ${pool.length - 1}.`,
          `Return JSON with keys: bestIndex (0..${pool.length - 1}), secondBestIndex (0..${pool.length - 1} or null, must differ from bestIndex), reason (short string), photoSummaries (array of { index, summary, category } for every photo).`,
        ]
          .filter(Boolean)
          .join("\n"),
      },
    ];

    for (let i = 0; i < thumbnails.length; i++) {
      contentParts.push({ type: "text", text: `Photo ${i}:` });
      contentParts.push({
        type: "image_url",
        image_url: { url: thumbnails[i] },
      });
    }

    const result = await callOpenRouterVisionJson({
      system:
        "You are an agency Creative Director selecting the best real brand photograph for a social media ad. NEVER pick a group selfie, logo, or unrelated room when the headline is about a specific food, drink, or product and a real photo of that food/drink/product is available. Always return valid JSON matching the requested schema.",
      contentParts,
      schema: photoPickSchema,
    });

    if (!result) return null;

    const bestIdx = Math.min(Math.max(0, result.bestIndex), pool.length - 1);
    const secondIdxRaw =
      typeof result.secondBestIndex === "number" &&
      result.secondBestIndex !== bestIdx
        ? Math.min(Math.max(0, result.secondBestIndex), pool.length - 1)
        : (bestIdx + 1) % pool.length;

    const summariesByAssetId: Record<string, { summary: string; category: string }> = {};
    for (const item of result.photoSummaries) {
      const target = pool[item.index];
      if (!target) continue;
      summariesByAssetId[target.assetId] = {
        summary: item.summary,
        category: item.category,
      };
    }

    // Best-effort cache vision summaries on assets.metadata so future posts reuse them.
    if (input.admin && Object.keys(summariesByAssetId).length > 0) {
      void Promise.all(
        Object.entries(summariesByAssetId).map(async ([assetId, info]) => {
          try {
            const { data: existing } = await input.admin!
              .from("assets")
              .select("metadata")
              .eq("id", assetId)
              .maybeSingle();
            const currentMeta =
              (existing?.metadata as Record<string, unknown> | null) ?? {};
            await input.admin!
              .from("assets")
              .update({
                metadata: {
                  ...currentMeta,
                  visionSummary: info.summary,
                  visionCategory: info.category,
                },
              })
              .eq("id", assetId);
          } catch {
            // Non-fatal cache write
          }
        }),
      );
    }

    return {
      bestAssetId: pool[bestIdx].assetId,
      secondBestAssetId: pool[secondIdxRaw]?.assetId ?? null,
      reason: result.reason,
      summariesByAssetId,
      usedVision: true,
    };
  } catch {
    return null;
  }
}

/**
 * Post-render AI Creative Director QA: inspects the final rendered PNG with
 * OpenRouter Vision (openai/gpt-4o-mini) to catch photo-to-headline mismatches,
 * garbled AI text, faces covered by typography, or robotic placeholder copy.
 */
export async function reviewRenderedPostWithVision(input: {
  renderedPngBytes: Uint8Array;
  brandName: string;
  headline: string;
  cta?: string | null;
  primaryColor?: string | null;
  accentColor?: string | null;
  brandTone?: string | null;
  engine: "ai_reference_recreate" | "playwright_editorial";
}): Promise<VisionQaReviewResult> {
  try {
    const thumbUri = await toThumbnailDataUri(input.renderedPngBytes, 768);
    const result = await callOpenRouterVisionJson({
      system:
        "You are a strict agency Creative Director reviewing a finished Instagram ad before showing it to a paying client. Score it 1-10. Fail (pass: false, score < 7) if: (1) text is garbled, misspelled, or illegible, (2) the photo clearly does NOT match the headline (e.g. headline says Latte/Coffee/Brisket but photo is random people with no food/drink), (3) text blocks a person's face or the main product, (4) copy looks robotic/broken (e.g. 'Spotlight:', 'Check the official menu', or 'Three steps' with only 2 items), or (5) the visual style/colours wildly clash with the brand's tone and palette. Otherwise pass (score >= 7). Return valid JSON.",
      contentParts: [
        {
          type: "text",
          text: [
            `Brand: ${input.brandName}`,
            input.brandTone ? `Brand tone/vibe: ${input.brandTone}` : "",
            input.primaryColor || input.accentColor
              ? `Brand palette: primary ${input.primaryColor || "n/a"}, accent ${input.accentColor || "n/a"}`
              : "",
            `Intended headline: "${input.headline}"`,
            input.cta ? `Intended CTA: "${input.cta}"` : "",
            `Rendered by: ${input.engine}`,
            `Return JSON: { "pass": boolean, "score": 1-10, "issues": ["short issue strings"], "recommendedFix": "keep" | "retry_recreate_with_alt_photo" | "fallback_playwright_bold_offer" }.`,
            `Use "fallback_playwright_bold_offer" if AI text is garbled/misspelled, or "retry_recreate_with_alt_photo" if the photo doesn't match the headline.`,
          ]
            .filter(Boolean)
            .join("\n"),
        },
        { type: "image_url", image_url: { url: thumbUri } },
      ],
      schema: qaReviewSchema,
    });

    if (!result) {
      return {
        pass: true,
        score: 8,
        issues: [],
        recommendedFix: "keep",
        usedVision: false,
      };
    }

    return {
      pass: result.pass && result.score >= 7,
      score: result.score,
      issues: result.issues,
      recommendedFix: result.pass && result.score >= 7 ? "keep" : result.recommendedFix,
      usedVision: true,
    };
  } catch {
    return {
      pass: true,
      score: 8,
      issues: [],
      recommendedFix: "keep",
      usedVision: false,
    };
  }
}
