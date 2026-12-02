import "server-only";

import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

type InstagramPost = {
  url: string;
  caption: string;
  mediaType: string;
};

function enabled() {
  return (
    process.env.FEATURE_ONBOARDING_INSTAGRAM_ANALYSIS === "true" &&
    Boolean(process.env.APIFY_TOKEN?.trim()) &&
    Boolean(process.env.APIFY_INSTAGRAM_PROFILE_ACTOR_ID?.trim())
  );
}

function recordHash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function normalisePosts(rows: unknown[]): InstagramPost[] {
  return rows
    .map((row) => {
      const value =
        row && typeof row === "object" ? (row as Record<string, unknown>) : {};
      const url = String(value.url ?? value.postUrl ?? value.link ?? "").trim();
      const caption = String(
        value.caption ?? value.text ?? value.description ?? "",
      ).trim();
      const mediaType = String(
        value.type ?? value.productType ?? value.mediaType ?? "IMAGE",
      ).toUpperCase();
      return { url, caption: caption.slice(0, 700), mediaType };
    })
    .filter((post) => post.url.startsWith("https://www.instagram.com/"))
    .slice(0, 12);
}

/**
 * Optional public-profile analysis. We retain only URLs, short captions and
 * aggregate style cues; post imagery and copy are never imported as creative
 * assets. The configured actor must support Apify's public Instagram scraper
 * input shape documented below.
 */
export async function analyseOnboardingInstagramVisuals(input: {
  database: SupabaseClient;
  brandId: string;
}) {
  if (!enabled()) return null;
  const { data: source } = await input.database
    .from("business_source_records")
    .select("source_url")
    .eq("brand_id", input.brandId)
    .eq("source_type", "PUBLIC_SOCIAL")
    .ilike("source_url", "%instagram.com%")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const profileUrl = source?.source_url?.trim();
  if (!profileUrl) return null;

  const existingHash = recordHash(`instagram-profile:${profileUrl}`);
  const { data: existing } = await input.database
    .from("brand_sources")
    .select("metadata")
    .eq("brand_id", input.brandId)
    .eq("source_type", "SOCIAL_PROFILE")
    .eq("content_hash", existingHash)
    .maybeSingle();
  const oldAnalysis = (existing?.metadata as Record<string, unknown> | null)
    ?.onboardingVisualAnalysis;
  if (oldAnalysis && typeof oldAnalysis === "object") return oldAnalysis;

  const actor = process.env
    .APIFY_INSTAGRAM_PROFILE_ACTOR_ID!.trim()
    .replace("/", "~");
  const response = await fetch(
    `https://api.apify.com/v2/acts/${encodeURIComponent(actor)}/run-sync-get-dataset-items?token=${encodeURIComponent(process.env.APIFY_TOKEN!.trim())}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        directUrls: [profileUrl],
        resultsType: "posts",
        resultsLimit: 12,
      }),
      signal: AbortSignal.timeout(45_000),
    },
  );
  if (!response.ok)
    throw new Error(`Instagram profile analysis returned ${response.status}.`);
  const posts = normalisePosts((await response.json()) as unknown[]);
  if (!posts.length) return null;
  const reels = posts.filter((post) =>
    /REEL|VIDEO/.test(post.mediaType),
  ).length;
  const averageCaptionWords = Math.round(
    posts.reduce(
      (sum, post) => sum + post.caption.split(/\s+/).filter(Boolean).length,
      0,
    ) / posts.length,
  );
  const summary = {
    postsAnalysed: posts.length,
    visualMix:
      reels >= Math.ceil(posts.length / 2) ? "motion-led" : "photo-led",
    captionStyle:
      averageCaptionWords <= 28
        ? "concise"
        : averageCaptionWords <= 85
          ? "story-led"
          : "detailed",
    analysedAt: new Date().toISOString(),
    policy:
      "Abstract public visual cues only. Do not reuse post imagery, captions, people, logos or claims.",
  };
  await input.database.from("brand_sources").upsert(
    {
      brand_id: input.brandId,
      source_type: "SOCIAL_PROFILE",
      source_url: profileUrl,
      source_title: "Public Instagram profile — abstract visual analysis",
      extracted_text: null,
      content_hash: existingHash,
      fetched_at: new Date().toISOString(),
      metadata: {
        onboardingVisualAnalysis: summary,
        postUrls: posts.map((post) => post.url),
      },
    },
    { onConflict: "brand_id,source_type,content_hash" },
  );
  return summary;
}

export function instagramVisualCueInstruction(value: unknown) {
  if (!value || typeof value !== "object") return "";
  const cue = value as {
    visualMix?: string;
    captionStyle?: string;
    postsAnalysed?: number;
  };
  if (!cue.visualMix || !cue.captionStyle) return "";
  return `Public Instagram reference: ${cue.postsAnalysed ?? "recent"} posts suggest a ${cue.visualMix}, ${cue.captionStyle} style. Use this only as an abstract original-composition cue; never copy, recreate, or claim those posts as source material.`;
}
