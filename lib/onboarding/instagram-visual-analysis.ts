import "server-only";

import { createHash } from "node:crypto";
import sharp from "sharp";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";

import { vertexGeminiUrl } from "@/lib/ai/gemini-client";
import { isOnboardingInstagramAnalysisEnabled } from "@/lib/config/features";
import { getServerEnvironment } from "@/lib/config/env";
import { extractComposioList } from "@/lib/inbox/normalize";
import { executeSocialTool } from "@/lib/social/composio";

const FIRECRAWL_SCRAPE_URL = "https://api.firecrawl.dev/v2/scrape";
const GEMINI_GENERATE_URL =
  "https://generativelanguage.googleapis.com/v1beta/models";
const POSTS_PROVIDER_FIRECRAWL =
  "firecrawl_alexandria:scrapecreators/instagram/user-posts";
const POSTS_PROVIDER_GRAPH =
  "instagram_graph_api:connected_user_media";
const MAX_POSTS = 12;
const VISION_CONCURRENCY = 4;
const ANALYSIS_CACHE_DAYS = 7;
const MAX_IMAGE_BYTES = 8_000_000;
const ANALYSIS_VERSION = "instagram-style-gemini-v3";
export const INSTAGRAM_STYLE_ANALYSIS_VERSION = ANALYSIS_VERSION;

const POLICY =
  "Abstract public visual cues only. Do not reuse post imagery, captions, people, logos or claims.";

const excludedInstagramPaths = new Set([
  "explore",
  "p",
  "reel",
  "reels",
  "stories",
  "tv",
  "watch",
  "video",
  "videos",
  "accounts",
  "direct",
]);

export type InstagramMediaType = "IMAGE" | "CAROUSEL" | "VIDEO" | "REEL";

export type InstagramPost = {
  id: string;
  code: string;
  url: string;
  caption: string;
  mediaType: InstagramMediaType;
  productType: string | null;
  takenAt: string | null;
  imageUrl: string | null;
  videoDurationSeconds: number | null;
  playCount: number | null;
  likeCount: number | null;
  commentCount: number | null;
};

const overlayTreatments = [
  "none",
  "solid-panel",
  "gradient-scrim",
  "full-bleed-type",
  "badge",
  "caption-bar",
  "other",
] as const;
const textPlacements = [
  "top",
  "center",
  "bottom",
  "left",
  "right",
  "multiple",
  "none",
] as const;
const typeStyles = [
  "serif",
  "sans",
  "display",
  "script",
  "mixed",
  "none",
] as const;
const captionStyles = [
  "concise",
  "story-led",
  "detailed",
  "question-led",
  "offer-led",
] as const;

function normaliseToken(value: unknown) {
  return typeof value === "string"
    ? value.trim().toLowerCase().replace(/[\s_]+/g, "-")
    : "";
}

function coercedEnum<const T extends readonly [string, ...string[]]>(
  values: T,
  fallback: T[number],
  infer?: (token: string) => T[number] | null,
) {
  return z.preprocess(
    (input) => {
      const token = normaliseToken(input);
      if ((values as readonly string[]).includes(token)) return token;
      return infer?.(token) ?? fallback;
    },
    z.enum(values),
  );
}

function cleanedString(max: number) {
  return z.preprocess(
    (input) =>
      typeof input === "string" ? input.trim().slice(0, max) : "",
    z.string().max(max),
  );
}

function nullableString(max: number) {
  return z.preprocess((input) => {
    if (typeof input !== "string") return null;
    const trimmed = input.trim().slice(0, max);
    return trimmed || null;
  }, z.string().max(max).nullable());
}

function cleanedStringList(itemMax: number, limit: number) {
  return z.preprocess((input) => {
    const raw = Array.isArray(input)
      ? input
      : typeof input === "string" && input.trim()
        ? [input]
        : [];
    return raw
      .filter((entry): entry is string => typeof entry === "string")
      .map((entry) => entry.trim().slice(0, itemMax))
      .filter(Boolean)
      .slice(0, limit);
  }, z.array(z.string().max(itemMax)).max(limit));
}

const textContrasts = [
  "light-on-dark",
  "dark-on-light",
  "mixed",
  "none",
] as const;

const overlaySchema = z.preprocess(
  (input) =>
    input && typeof input === "object" && !Array.isArray(input) ? input : {},
  z.object({
    hasText: z
      .preprocess((input) => {
        if (typeof input === "boolean") return input;
        if (typeof input === "string")
          return /^(true|yes|1)$/i.test(input.trim());
        return Boolean(input);
      }, z.boolean())
      .default(false),
    treatment: coercedEnum(overlayTreatments, "other", (token) => {
      if (/none|no-?text|without/.test(token)) return "none";
      if (/gradient|scrim|vignette|fade|shadow/.test(token))
        return "gradient-scrim";
      if (/solid|panel|card|box|block|glass/.test(token))
        return "solid-panel";
      if (/caption|bar|banner|strip|ribbon/.test(token)) return "caption-bar";
      if (/badge|pill|tag|sticker|label/.test(token)) return "badge";
      if (/bleed|direct|plain|typography|overlay|text-over/.test(token))
        return "full-bleed-type";
      return "other";
    }).default("none"),
    placement: coercedEnum(textPlacements, "none", (token) => {
      if (/multiple|both|top.*bottom|bottom.*top|corner|split/.test(token))
        return "multiple";
      if (/top/.test(token)) return "top";
      if (/center|middle/.test(token)) return "center";
      if (/bottom|lower/.test(token)) return "bottom";
      if (/left/.test(token)) return "left";
      if (/right/.test(token)) return "right";
      return "none";
    }).default("none"),
    typeStyle: coercedEnum(typeStyles, "none", (token) => {
      if (/mixed|combination/.test(token)) return "mixed";
      if (/script|cursive|hand|calligraph/.test(token)) return "script";
      if (/display|decorative|outline|condensed/.test(token)) return "display";
      if (/sans|grotesk|gothic|helvetica|inter|arial/.test(token))
        return "sans";
      if (/serif|times|georgia|playfair/.test(token)) return "serif";
      return "none";
    }).default("none"),
    headlineStyle: cleanedString(160).default(""),
    textContrast: coercedEnum(textContrasts, "none", (token) => {
      if (/light.*dark|white.*dark|on-dark/.test(token))
        return "light-on-dark";
      if (/dark.*light|black.*light|on-light/.test(token))
        return "dark-on-light";
      if (/mixed|varying/.test(token)) return "mixed";
      return "none";
    }).default("none"),
  }),
);

export const instagramPostAnalysisSchema = z.object({
  dominantColours: cleanedStringList(24, 8).default([]),
  imageStyle: cleanedString(120).default(""),
  subject: cleanedString(160).default(""),
  composition: cleanedString(180).default(""),
  lighting: cleanedString(100).default(""),
  overlay: overlaySchema,
  mood: cleanedStringList(40, 6).default([]),
  captionStyle: coercedEnum(captionStyles, "concise", (token) => {
    if (token.includes("?") || /question/.test(token)) return "question-led";
    if (/offer|promo|sale|cta|call-to-action/.test(token))
      return "offer-led";
    if (/story|narrative|long-form/.test(token)) return "story-led";
    if (/detail|long|informat/.test(token)) return "detailed";
    return "concise";
  }).default("concise"),
  captionHook: nullableString(180).default(null),
  hashtags: cleanedStringList(60, 15).default([]),
  callToAction: nullableString(100).default(null),
  brandCues: cleanedStringList(80, 6).default([]),
  contentTheme: nullableString(80).default(null),
  postIdeaAngle: nullableString(140).default(null),
});

export type InstagramPostAnalysis = z.infer<typeof instagramPostAnalysisSchema>;

export type InstagramStyleSummary = {
  postsAnalysed: number;
  postsRequested: number;
  visionAnalysed: number;
  visualMix: "motion-led" | "photo-led";
  mediaMix: Record<string, number>;
  captionStyle: (typeof captionStyles)[number];
  averageCaptionWords: number;
  palette: string[];
  overlayUsage: {
    postsWithText: number;
    share: number;
    treatments: string[];
    placements: string[];
    typography: string[];
  };
  composition: string[];
  imageStyles: string[];
  mood: string[];
  hashtags: string[];
  callsToAction: string[];
  contentThemes?: string[];
  contentIdeas?: string[];
  analysedAt: string;
  analysisVersion: string;
  policy: string;
};

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function textValue(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function numberValue(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : null;
}

function recordHash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function normaliseHexColour(value: string): string | null {
  const match = value.trim().match(/#([0-9a-f]{6}|[0-9a-f]{3})\b/i);
  if (!match) return null;
  const hex = match[1]!.length === 3
    ? match[1]!.split("").map((char) => `${char}${char}`).join("")
    : match[1]!;
  return `#${hex.toUpperCase()}`;
}

export function parseInstagramProfileHandle(value: string): string | null {
  try {
    const url = new URL(value.trim());
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    if (host !== "instagram.com") return null;
    const segments = url.pathname.split("/").filter(Boolean);
    if (segments.length !== 1) return null;
    const handle = decodeURIComponent(segments[0]!).toLowerCase();
    if (excludedInstagramPaths.has(handle)) return null;
    if (!/^[a-z0-9._]{1,30}$/i.test(handle)) return null;
    return handle;
  } catch {
    return null;
  }
}

function parseCaption(value: unknown) {
  if (typeof value === "string") return value.trim();
  const caption = record(value);
  const text = textValue(caption.text) || textValue(caption.caption);
  return text;
}

function parseImageUrl(item: Record<string, unknown>) {
  const candidates: Array<{ url: string; area: number }> = [];
  const collect = (value: unknown) => {
    if (!Array.isArray(value)) return;
    for (const entry of value) {
      const candidate = record(entry);
      const url = textValue(candidate.url);
      if (!url) continue;
      const width = numberValue(candidate.width) ?? 0;
      const height = numberValue(candidate.height) ?? 0;
      candidates.push({ url, area: width * height });
    }
  };
  collect(record(item.image_versions2).candidates);
  collect(item.image_versions2);
  candidates.sort((a, b) => b.area - a.area);
  return (
    candidates[0]?.url ||
    textValue(item.display_uri) ||
    textValue(item.thumbnail_url) ||
    textValue(item.thumbnail_src) ||
    null
  );
}

function inferMediaType(item: Record<string, unknown>): InstagramMediaType {
  const productType = textValue(item.product_type).toUpperCase();
  const rawMediaType = numberValue(item.media_type);
  const mediaTypeText = textValue(item.media_type).toUpperCase();
  if (/CLIP|REEL/.test(productType)) return "REEL";
  if (
    productType.includes("CAROUSEL") ||
    rawMediaType === 8 ||
    mediaTypeText === "CAROUSEL_ALBUM"
  ) {
    return "CAROUSEL";
  }
  if (
    productType.includes("VIDEO") ||
    rawMediaType === 2 ||
    mediaTypeText === "VIDEO" ||
    (Array.isArray(item.video_versions) && item.video_versions.length > 0)
  ) {
    return "VIDEO";
  }
  return "IMAGE";
}

function parseTakenAt(value: unknown) {
  if (typeof value === "string" && value.trim()) {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }
  const seconds = numberValue(value);
  if (seconds === null || seconds <= 0) return null;
  const date = new Date(seconds * 1000);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function normaliseInstagramPosts(
  rows: unknown[],
  limit = MAX_POSTS,
): InstagramPost[] {
  const seen = new Set<string>();
  const posts: InstagramPost[] = [];
  for (const raw of rows) {
    const unwrapped = record(raw);
    const item = record(unwrapped.media ?? unwrapped.node ?? unwrapped);
    const code = textValue(item.code) || textValue(item.shortcode);
    const id = textValue(item.id) || code;
    if (!id && !code) continue;
    const mediaType = inferMediaType(item);
    const productType = textValue(item.product_type).toUpperCase() || null;
    const url = (
      textValue(item.url) ||
      textValue(item.postUrl) ||
      textValue(item.link) ||
      (code
        ? mediaType === "REEL"
          ? `https://www.instagram.com/reel/${code}/`
          : `https://www.instagram.com/p/${code}/`
        : "")
    ).replace(
      /^https?:\/\/instagram\.com\//i,
      "https://www.instagram.com/",
    );
    if (!url.startsWith("https://www.instagram.com/")) continue;
    const key = id || code || url;
    if (seen.has(key)) continue;
    seen.add(key);
    posts.push({
      id,
      code: code || id,
      url,
      caption: parseCaption(item.caption ?? item.text ?? item.description),
      mediaType,
      productType,
      takenAt: parseTakenAt(item.taken_at ?? item.takenAt),
      imageUrl: parseImageUrl(item),
      videoDurationSeconds: numberValue(item.video_duration),
      playCount: numberValue(item.play_count ?? item.video_play_count),
      likeCount: numberValue(item.like_count),
      commentCount: numberValue(item.comment_count),
    });
    if (posts.length >= limit) break;
  }
  return posts;
}

function parseInstagramShortcode(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    if (host !== "instagram.com") return "";
    const segments = url.pathname.split("/").filter(Boolean);
    if (
      segments.length >= 2 &&
      ["p", "reel", "reels", "tv"].includes(segments[0]!.toLowerCase())
    ) {
      return decodeURIComponent(segments[1]!);
    }
  } catch {
    // ignore malformed permalinks
  }
  return "";
}

function graphSingleImageUrl(item: Record<string, unknown>) {
  const mediaType = textValue(item.media_type).toUpperCase();
  if (mediaType === "VIDEO" || mediaType === "REELS") {
    // Graph's media_url for video is an mp4; use the poster frame instead.
    return textValue(item.thumbnail_url) || null;
  }
  return textValue(item.media_url) || textValue(item.thumbnail_url) || null;
}

function graphPostImageUrl(item: Record<string, unknown>) {
  const mediaType = textValue(item.media_type).toUpperCase();
  if (mediaType === "CAROUSEL_ALBUM") {
    const rawChildren = item.children;
    const children = Array.isArray(rawChildren)
      ? rawChildren
      : Array.isArray(record(rawChildren).data)
        ? (record(rawChildren).data as unknown[])
        : [];
    for (const raw of children) {
      const url = graphSingleImageUrl(record(raw));
      if (url) return url;
    }
  }
  return graphSingleImageUrl(item);
}

/**
 * Normalises Instagram Graph API media rows (from a connected account's own
 * `/media` edge) into the same shape as the public Firecrawl path.
 */
export function normaliseInstagramGraphPosts(
  rows: unknown[],
  limit = MAX_POSTS,
): InstagramPost[] {
  const mapped: unknown[] = [];
  for (const raw of rows) {
    const item = record(raw);
    const id = textValue(item.id);
    const permalink = textValue(item.permalink);
    if (!id && !permalink) continue;
    const code =
      parseInstagramShortcode(permalink) || textValue(item.shortcode) || id;
    const imageUrl = graphPostImageUrl(item);
    mapped.push({
      id: id || code,
      code,
      ...(permalink ? { url: permalink } : {}),
      caption: item.caption,
      media_type: textValue(item.media_type) || undefined,
      product_type:
        textValue(item.media_product_type) ||
        textValue(item.product_type) ||
        undefined,
      taken_at: item.timestamp ?? item.taken_at,
      ...(imageUrl ? { thumbnail_url: imageUrl } : {}),
      like_count: item.like_count,
      comment_count: item.comments_count ?? item.comment_count,
    });
  }
  return normaliseInstagramPosts(mapped, limit);
}

function alexandriaResults(payload: unknown): Record<string, unknown>[] {
  const data = record(record(payload).data);
  const alexandria = data.alexandria;
  if (Array.isArray(alexandria)) {
    return alexandria.map(record);
  }
  if (alexandria && typeof alexandria === "object") {
    return [record(alexandria)];
  }
  return [];
}

/** Pulls the provider payload out of Firecrawl's Alexandria scrape envelope. */
export function extractAlexandriaPostItems(payload: unknown): unknown[] {
  const root = record(payload);
  const data = root.data;
  if (Array.isArray(data)) return data;
  const dataRecord = record(data);
  const nestedData = record(dataRecord.data);
  for (const result of alexandriaResults(payload)) {
    const resultData = record(result.data);
    for (const candidate of [
      resultData.items,
      result.items,
      resultData.posts,
      result.posts,
    ]) {
      if (Array.isArray(candidate) && candidate.length) return candidate;
    }
  }
  for (const candidate of [
    dataRecord.items,
    nestedData.items,
    root.items,
    dataRecord.posts,
    root.posts,
  ]) {
    if (Array.isArray(candidate)) return candidate;
  }
  return [];
}

/** Reads the pagination cursor from Firecrawl's Alexandria envelope. */
export function extractAlexandriaNextCursor(payload: unknown): string | null {
  for (const result of alexandriaResults(payload)) {
    const resultData = record(result.data);
    for (const candidate of [
      resultData.next_max_id,
      result.next_max_id,
      resultData.max_id,
    ]) {
      const cursor = textValue(candidate);
      if (cursor) return cursor;
    }
  }
  const root = record(payload);
  const data = record(root.data);
  const nested = record(data.data);
  for (const candidate of [
    data.next_max_id,
    nested.next_max_id,
    root.next_max_id,
    data.cursor,
    data.max_id,
  ]) {
    const cursor = textValue(candidate);
    if (cursor) return cursor;
  }
  return null;
}

function classifyCaption(caption: string): (typeof captionStyles)[number] {
  const trimmed = caption.trim();
  const words = trimmed.split(/\s+/).filter(Boolean).length;
  if (/[?]/.test(trimmed)) return "question-led";
  if (/\b(book|order|visit|shop|call|reserve|dm|link in bio|try|claim|get)\b/i.test(trimmed))
    return "offer-led";
  if (words <= 28) return "concise";
  if (words <= 85) return "story-led";
  return "detailed";
}

function topValues(counts: Map<string, number>, limit: number) {
  return [...counts.entries()]
    .filter(([value]) => value.trim().length > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([value]) => value);
}

function increment(map: Map<string, number>, key: string, amount = 1) {
  if (!key.trim()) return;
  map.set(key, (map.get(key) ?? 0) + amount);
}

export function aggregateInstagramStyle(input: {
  items: Array<{ post: InstagramPost; analysis: InstagramPostAnalysis | null }>;
  analysedAt?: string;
  postsRequested?: number;
}): InstagramStyleSummary {
  const { items } = input;
  const total = items.length;
  const analyses = items
    .map((item) => item.analysis)
    .filter((analysis): analysis is InstagramPostAnalysis => Boolean(analysis));
  const mediaMix: Record<string, number> = {};
  let motionPosts = 0;
  let totalCaptionWords = 0;
  const paletteCounts = new Map<string, number>();
  const treatmentCounts = new Map<string, number>();
  const placementCounts = new Map<string, number>();
  const typographyCounts = new Map<string, number>();
  const compositionCounts = new Map<string, number>();
  const imageStyleCounts = new Map<string, number>();
  const moodCounts = new Map<string, number>();
  const hashtagCounts = new Map<string, number>();
  const ctaCounts = new Map<string, number>();
  const captionStyleCounts = new Map<string, number>();
  const contentThemeCounts = new Map<string, number>();
  const contentIdeasSet = new Set<string>();
  let postsWithText = 0;

  for (const { post, analysis } of items) {
    mediaMix[post.mediaType] = (mediaMix[post.mediaType] ?? 0) + 1;
    if (post.mediaType === "REEL" || post.mediaType === "VIDEO") motionPosts += 1;
    const words = post.caption.split(/\s+/).filter(Boolean).length;
    totalCaptionWords += words;
    const captionStyle = analysis?.captionStyle ?? classifyCaption(post.caption);
    increment(captionStyleCounts, captionStyle);
    if (!analysis) continue;
    for (const colour of analysis.dominantColours) {
      const normalised = normaliseHexColour(colour);
      if (normalised) increment(paletteCounts, normalised);
    }
    if (analysis.overlay.hasText) {
      postsWithText += 1;
      increment(treatmentCounts, analysis.overlay.treatment);
      increment(placementCounts, analysis.overlay.placement);
      increment(typographyCounts, analysis.overlay.typeStyle);
    }
    increment(compositionCounts, analysis.composition);
    increment(imageStyleCounts, analysis.imageStyle);
    for (const mood of analysis.mood) increment(moodCounts, mood.toLowerCase());
    for (const hashtag of analysis.hashtags) {
      const clean = hashtag.trim().replace(/^#/, "");
      if (clean) increment(hashtagCounts, `#${clean}`);
    }
    if (analysis.callToAction) increment(ctaCounts, analysis.callToAction.trim());
    if (analysis.contentTheme) {
      increment(contentThemeCounts, analysis.contentTheme.trim());
    }
    if (analysis.postIdeaAngle) {
      const cleanIdea = analysis.postIdeaAngle.trim();
      if (cleanIdea.length >= 10) contentIdeasSet.add(cleanIdea);
    }
  }

  const averageCaptionWords = total
    ? Math.round(totalCaptionWords / total)
    : 0;
  const dominantCaptionStyle =
    topValues(captionStyleCounts, 1)[0] ??
    (averageCaptionWords <= 28
      ? "concise"
      : averageCaptionWords <= 85
        ? "story-led"
        : "detailed");
  const motionLed = motionPosts >= Math.ceil(total / 2);

  return {
    postsAnalysed: total,
    postsRequested: input.postsRequested ?? total,
    visionAnalysed: analyses.length,
    visualMix: motionLed ? "motion-led" : "photo-led",
    mediaMix,
    captionStyle: dominantCaptionStyle as (typeof captionStyles)[number],
    averageCaptionWords,
    palette: topValues(paletteCounts, 6),
    overlayUsage: {
      postsWithText,
      share: total ? Math.round((postsWithText / total) * 100) / 100 : 0,
      treatments: topValues(treatmentCounts, 4),
      placements: topValues(placementCounts, 4),
      typography: topValues(typographyCounts, 4),
    },
    composition: topValues(compositionCounts, 5),
    imageStyles: topValues(imageStyleCounts, 5),
    mood: topValues(moodCounts, 6),
    hashtags: topValues(hashtagCounts, 8),
    callsToAction: topValues(ctaCounts, 3),
    contentThemes: topValues(contentThemeCounts, 6),
    contentIdeas: [...contentIdeasSet].slice(0, 5),
    analysedAt: input.analysedAt ?? new Date().toISOString(),
    analysisVersion: ANALYSIS_VERSION,
    policy: POLICY,
  };
}

export function instagramContentIdeaHints(value: unknown): string[] {
  if (!value || typeof value !== "object") return [];
  const cue = value as Partial<InstagramStyleSummary>;
  const hints: string[] = [];
  if (Array.isArray(cue.contentIdeas)) {
    for (const idea of cue.contentIdeas) {
      if (typeof idea === "string" && idea.trim().length >= 8) {
        hints.push(`Instagram feed theme: ${idea.trim()}`);
      }
    }
  }
  if (hints.length < 3 && Array.isArray(cue.contentThemes)) {
    for (const theme of cue.contentThemes) {
      if (typeof theme === "string" && theme.trim().length >= 4) {
        hints.push(`Instagram recurring topic: ${theme.trim()}`);
      }
    }
  }
  return hints.slice(0, 4);
}

export function instagramVisualCueInstruction(value: unknown) {
  if (!value || typeof value !== "object") return "";
  const cue = value as Partial<InstagramStyleSummary>;
  if (!cue.visualMix || !cue.captionStyle) return "";
  const details: string[] = [];
  if (Array.isArray(cue.palette) && cue.palette.length) {
    details.push(`recurring palette ${cue.palette.slice(0, 6).join(", ")}`);
  }
  if (cue.overlayUsage) {
    const percent = Math.round((cue.overlayUsage.share ?? 0) * 100);
    details.push(
      percent > 0
        ? `${percent}% of posts use text-on-image (${cue.overlayUsage.treatments.join(", ") || "unspecified treatment"})`
        : "posts rarely use text-on-image",
    );
  }
  if (Array.isArray(cue.imageStyles) && cue.imageStyles.length) {
    details.push(`visual treatment: ${cue.imageStyles.slice(0, 3).join(", ")}`);
  }
  if (Array.isArray(cue.mood) && cue.mood.length) {
    details.push(`mood: ${cue.mood.slice(0, 4).join(", ")}`);
  }
  if (Array.isArray(cue.contentThemes) && cue.contentThemes.length) {
    details.push(
      `recurring post themes: ${cue.contentThemes.slice(0, 4).join(", ")}`,
    );
  }
  const cueSuffix = details.length ? ` Observed: ${details.join("; ")}.` : "";
  return `Public Instagram reference: ${cue.postsAnalysed ?? "recent"} posts suggest a ${cue.visualMix}, ${cue.captionStyle} style.${cueSuffix} Use this only as an abstract original-composition and topic-direction cue; never copy, recreate, or claim those posts as source material.`;
}

/**
 * Stronger content-generation steering built from the stored Instagram style
 * summary. Injected into creative strategy, brief copy and visual prompts so
 * future posts match the client's observed style without reusing their media
 * or captions.
 */
export function instagramStylePromptInstruction(value: unknown): string {
  const base = instagramVisualCueInstruction(value);
  if (!base) return "";
  const cue = value as Partial<InstagramStyleSummary>;
  const extras: string[] = [];
  if (typeof cue.captionStyle === "string") {
    extras.push(
      `Match the ${cue.captionStyle} caption style${
        typeof cue.averageCaptionWords === "number"
          ? ` (average ~${cue.averageCaptionWords} words)`
          : ""
      }.`,
    );
  }
  if (Array.isArray(cue.callsToAction) && cue.callsToAction.length) {
    extras.push(`Recurring CTA language: ${cue.callsToAction.slice(0, 3).join(", ")}.`);
  }
  if (Array.isArray(cue.hashtags) && cue.hashtags.length) {
    extras.push(`Recurring hashtags: ${cue.hashtags.slice(0, 6).join(", ")}.`);
  }
  if (cue.mediaMix && typeof cue.mediaMix === "object") {
    const mix = Object.entries(cue.mediaMix)
      .filter(([, count]) => typeof count === "number" && count > 0)
      .sort((a, b) => Number(b[1]) - Number(a[1]))
      .slice(0, 4)
      .map(([type, count]) => `${type.toLowerCase()} ${count}`);
    if (mix.length) extras.push(`Observed media mix: ${mix.join(", ")}.`);
  }
  return [base, ...extras].join(" ");
}

function isSafeImageUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      /^(127|10|0)\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host === "[::1]"
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function compressImageBytesToInlineData(
  bytes: Buffer,
  contentType: string,
): Promise<{ mimeType: string; data: string }> {
  if (bytes.length > MAX_IMAGE_BYTES) {
    throw new Error("Instagram image exceeds the analysis size limit.");
  }
  try {
    const compressed = await sharp(bytes)
      .rotate()
      .resize({ width: 768, height: 960, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 72 })
      .toBuffer();
    return { mimeType: "image/jpeg", data: compressed.toString("base64") };
  } catch {
    return {
      mimeType: contentType || "image/jpeg",
      data: bytes.toString("base64"),
    };
  }
}

async function imageToInlineData(url: string): Promise<{
  mimeType: string;
  data: string;
}> {
  if (!isSafeImageUrl(url)) throw new Error("Instagram image URL is not safe.");
  const response = await fetch(url, {
    headers: { Accept: "image/*" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    throw new Error(`Instagram image download returned ${response.status}.`);
  }
  const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
  if (contentType && !contentType.startsWith("image/")) {
    throw new Error("Instagram media URL did not return an image.");
  }
  const length = Number(response.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > MAX_IMAGE_BYTES) {
    throw new Error("Instagram image exceeds the analysis size limit.");
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  return compressImageBytesToInlineData(bytes, contentType);
}

function parseJsonContent(content: string) {
  const fenced = content.match(/^```(?:json)?\s*([\s\S]*?)```$/i);
  const raw = (fenced?.[1] ?? content).trim();
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(raw.slice(start, end + 1)) as unknown;
    }
    throw new Error("Vision analysis returned invalid JSON.");
  }
}

function geminiModelId(model: string) {
  return model.trim().replace(/^(?:google\/|models\/)/, "");
}

const GEMINI_SYSTEM_INSTRUCTION =
  "You analyse public brand social posts for abstract visual style cues. Never reproduce or quote the post as source content. Describe visual patterns only: palette, composition, lighting, typography and overlay treatment. Caption analysis must be abstract (style, hook shape, CTA presence) and grounded only in the supplied caption. Return one JSON object matching the requested keys.";

function visionUserPrompt(post: InstagramPost, caption: string) {
  return `Analyse this ${post.mediaType.toLowerCase()} post for brand styling cues.${caption ? ` Caption for tone context only (do not quote): ${caption}` : " No caption supplied."}

Return JSON with exactly these keys:
{
  "dominantColours": ["#RRGGBB", "up to 6"],
  "imageStyle": "short visual treatment label",
  "subject": "what is shown",
  "composition": "short composition label e.g. centered hero, off-center subject, top-down flatlay",
  "lighting": "short lighting label",
  "overlay": {
    "hasText": true/false,
    "treatment": "none|solid-panel|gradient-scrim|full-bleed-type|badge|caption-bar|other",
    "placement": "top|center|bottom|left|right|multiple|none",
    "typeStyle": "serif|sans|display|script|mixed|none",
    "headlineStyle": "short description of weight/case/scale if text is present",
    "textContrast": "light-on-dark|dark-on-light|mixed|none"
  },
  "mood": ["up to 4 short mood tags"],
  "captionStyle": "concise|story-led|detailed|question-led|offer-led",
  "captionHook": "one-line description of the hook shape or null",
  "hashtags": ["#hashtag"],
  "callToAction": "short CTA phrase if present or null",
  "brandCues": ["short reusable styling cue"],
  "contentTheme": "short 2-5 word topic theme e.g. Weekend brunch specials, Private event hire, Seasonal drinks, or null",
  "postIdeaAngle": "one original fresh post angle inspired by this theme (never copy the caption) or null"
}`;
}

async function requestGeminiVision(input: {
  mode: "studio" | "vertex";
  apiKey: string;
  model: string;
  project?: string;
  location?: string;
  userText: string;
  image: { mimeType: string; data: string };
}): Promise<string> {
  const label = input.mode === "studio" ? "Gemini API" : "Vertex AI";
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  let url: string;
  if (input.mode === "studio") {
    url = `${GEMINI_GENERATE_URL}/${encodeURIComponent(input.model)}:generateContent?key=${encodeURIComponent(input.apiKey)}`;
  } else {
    if (!input.project) {
      throw new Error("GOOGLE_CLOUD_PROJECT is required for Vertex fallback.");
    }
    url = vertexGeminiUrl({
      project: input.project,
      location: input.location || "global",
      model: input.model,
    });
    headers["x-goog-api-key"] = input.apiKey;
  }

  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: GEMINI_SYSTEM_INSTRUCTION }],
      },
      contents: [
        {
          role: "user",
          parts: [
            { text: input.userText },
            {
              inlineData: {
                mimeType: input.image.mimeType,
                data: input.image.data,
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0,
        responseMimeType: "application/json",
      },
    }),
    signal: AbortSignal.timeout(50_000),
  });
  if (!response.ok) {
    let detail = "";
    try {
      const body = (await response.json()) as {
        error?: { message?: string } | string;
        message?: string;
      };
      detail =
        typeof body.error === "string"
          ? body.error
          : textValue(body.error?.message ?? body.message);
    } catch {
      // ignore invalid error payloads
    }
    throw new Error(
      `${label} vision analysis failed (${response.status})${detail ? `: ${detail.slice(0, 160)}` : ""}.`,
    );
  }
  const payload = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
      finishReason?: string;
    }>;
    promptFeedback?: { blockReason?: string };
  };
  const content = (payload.candidates?.[0]?.content?.parts ?? [])
    .map((part) => (typeof part.text === "string" ? part.text : ""))
    .join("")
    .trim();
  if (!content) {
    const reason =
      textValue(payload.promptFeedback?.blockReason) ||
      textValue(payload.candidates?.[0]?.finishReason);
    throw new Error(
      `${label} vision analysis returned no content${reason ? ` (${reason.slice(0, 80)})` : ""}.`,
    );
  }
  return content;
}

async function requestOpenRouterVision(input: {
  apiKey: string;
  userText: string;
  image: { mimeType: string; data: string };
}) {
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "openai/gpt-4o-mini",
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: GEMINI_SYSTEM_INSTRUCTION },
        {
          role: "user",
          content: [
            { type: "text", text: input.userText },
            {
              type: "image_url",
              image_url: {
                url: `data:${input.image.mimeType};base64,${input.image.data}`,
              },
            },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    throw new Error(`OpenRouter vision failed (${response.status}).`);
  }
  const body = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = body.choices?.[0]?.message?.content;
  if (!content) throw new Error("OpenRouter vision returned empty content.");
  return content;
}

async function analysePostWithVision(
  post: InstagramPost,
  context: {
    studioApiKey?: string;
    vertex: { apiKey: string; project: string; location: string } | null;
    model: string;
  },
  imageOverride?: { mimeType: string; data: string },
): Promise<InstagramPostAnalysis> {
  if (!post.imageUrl && !imageOverride) {
    throw new Error("Post has no image or poster frame.");
  }
  const image =
    imageOverride ??
    (await imageToInlineData(post.imageUrl as string));
  const model = geminiModelId(context.model);
  const userText = visionUserPrompt(post, post.caption.slice(0, 800));
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();
  const run = async (mode: "studio" | "vertex", apiKey: string) => {
    const content = await requestGeminiVision({
      mode,
      apiKey,
      model,
      project: context.vertex?.project,
      location: context.vertex?.location,
      userText,
      image,
    });
    return instagramPostAnalysisSchema.parse(parseJsonContent(content));
  };

  let lastError: unknown = null;
  if (context.studioApiKey) {
    try {
      return await run("studio", context.studioApiKey);
    } catch (error) {
      lastError = error;
      console.warn("Instagram Gemini API analysis failed; trying fallback", {
        reason: error instanceof Error ? error.message.slice(0, 180) : "UNKNOWN",
      });
    }
  }
  if (context.vertex) {
    try {
      return await run("vertex", context.vertex.apiKey);
    } catch (error) {
      lastError = error;
      console.warn("Instagram Vertex vision failed; trying OpenRouter fallback", {
        reason: error instanceof Error ? error.message.slice(0, 180) : "UNKNOWN",
      });
    }
  }
  if (openRouterKey) {
    const content = await requestOpenRouterVision({
      apiKey: openRouterKey,
      userText,
      image,
    });
    return instagramPostAnalysisSchema.parse(parseJsonContent(content));
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("No vision provider is configured for Instagram analysis.");
}

/**
 * Analyzes a downloaded/uploaded Instagram post image with the same vision
 * providers and schema used by onboarding. Accepts local bytes (from
 * Instaloader) or falls back to the post's public image URL.
 */
export async function analyseInstagramPostVisual(input: {
  post: InstagramPost;
  imageBytes?: Uint8Array;
  mimeType?: string;
}): Promise<InstagramPostAnalysis> {
  const env = getServerEnvironment();
  const studioKey = env.GEMINI_API_KEY?.trim() || undefined;
  const vertexKey = env.GOOGLE_API_KEY?.trim();
  const vertexProject = env.GOOGLE_CLOUD_PROJECT?.trim();
  const vertexAuth =
    vertexKey && vertexProject
      ? {
          apiKey: vertexKey,
          project: vertexProject,
          location: env.GOOGLE_CLOUD_LOCATION?.trim() || "global",
        }
      : null;
  if (!studioKey && !vertexAuth && !process.env.OPENROUTER_API_KEY?.trim()) {
    throw new Error(
      "GEMINI_API_KEY (or GOOGLE_API_KEY + GOOGLE_CLOUD_PROJECT) is not configured for vision analysis.",
    );
  }
  const image = input.imageBytes
    ? await compressImageBytesToInlineData(
        Buffer.from(input.imageBytes),
        (input.mimeType ?? "image/jpeg").toLowerCase(),
      )
    : undefined;
  return analysePostWithVision(
    input.post,
    {
      studioApiKey: studioKey,
      vertex: vertexAuth,
      model: env.INSTAGRAM_ANALYSIS_VISION_MODEL,
    },
    image,
  );
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  mapper: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  const workers = Array.from(
    { length: Math.min(concurrency, items.length) },
    async () => {
      while (nextIndex < items.length) {
        const index = nextIndex;
        nextIndex += 1;
        results[index] = await mapper(items[index]!);
      }
    },
  );
  await Promise.all(workers);
  return results;
}

export async function fetchAlexandriaPosts(input: {
  handle: string;
  apiKey: string;
  nextMaxId?: string | null;
}): Promise<unknown> {
  const response = await fetch(FIRECRAWL_SCRAPE_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      alexandria: {
        provider: "scrapecreators",
        capability: "instagram/user-posts",
        options: {
          handle: input.handle,
          ...(input.nextMaxId ? { next_max_id: input.nextMaxId } : {}),
        },
      },
    }),
    signal: AbortSignal.timeout(45_000),
  });
  if (!response.ok) {
    let detail = "";
    try {
      const body = (await response.json()) as Record<string, unknown>;
      detail = textValue(body.error ?? body.message ?? record(body.data).error);
    } catch {
      // ignore invalid error payloads
    }
    throw new Error(
      `Instagram post lookup returned ${response.status}${detail ? `: ${detail.slice(0, 160)}` : ""}.`,
    );
  }
  return (await response.json()) as unknown;
}

async function fetchConnectedInstagramPosts(input: {
  workspaceId: string;
  connection: {
    accountExternalId: string;
    composioConnectedAccountId: string;
  };
}): Promise<unknown[]> {
  const result = await executeSocialTool({
    provider: "instagram",
    workspaceId: input.workspaceId,
    connectedAccountId: input.connection.composioConnectedAccountId,
    tool: "INSTAGRAM_GET_USER_MEDIA",
    arguments: {
      ig_user_id: input.connection.accountExternalId || "me",
      limit: MAX_POSTS,
      graph_api_version: "v21.0",
    },
  });
  return extractComposioList(result);
}

type ConnectedInstagramConnection = {
  accountExternalId: string;
  accountName: string | null;
  composioConnectedAccountId: string;
};

function normaliseInstagramUsername(value: unknown) {
  const username = textValue(value).replace(/^@/, "").toLowerCase();
  return /^[a-z0-9._]{1,30}$/.test(username) ? username : null;
}

async function findBrandWorkspaceId(
  database: SupabaseClient,
  brandId: string,
) {
  const { data } = await database
    .from("brands")
    .select("workspace_id")
    .eq("id", brandId)
    .maybeSingle();
  return textValue(data?.workspace_id) || undefined;
}

async function findConnectedInstagramAccount(
  database: SupabaseClient,
  workspaceId: string,
  handle: string | null,
): Promise<ConnectedInstagramConnection | null> {
  try {
    const { data } = await database
      .from("social_connections")
      .select(
        "id,account_external_id,account_name,composio_connected_account_id",
      )
      .eq("workspace_id", workspaceId)
      .eq("provider", "INSTAGRAM")
      .eq("status", "ACTIVE")
      .order("updated_at", { ascending: false })
      .limit(10);
    const connections = (Array.isArray(data) ? data : [])
      .map((raw) => {
        const row = record(raw);
        return {
          accountExternalId: textValue(row.account_external_id),
          accountName: textValue(row.account_name) || null,
          composioConnectedAccountId: textValue(
            row.composio_connected_account_id,
          ),
        };
      })
      .filter(
        (connection) =>
          connection.accountExternalId &&
          connection.composioConnectedAccountId,
      );
    if (!connections.length) return null;

    if (handle) {
      const target = normaliseInstagramUsername(handle);
      return (
        connections.find(
          (connection) =>
            normaliseInstagramUsername(connection.accountName) === target,
        ) ?? null
      );
    }
    return connections.length === 1 ? connections[0]! : null;
  } catch (error) {
    console.warn("Connected Instagram lookup was unavailable", {
      workspaceId,
      reason: error instanceof Error ? error.message : "UNKNOWN",
    });
    return null;
  }
}

async function findInstagramProfileUrl(
  database: SupabaseClient,
  brandId: string,
) {
  const { data: researchSource } = await database
    .from("business_source_records")
    .select("source_url")
    .eq("brand_id", brandId)
    .eq("source_type", "PUBLIC_SOCIAL")
    .ilike("source_url", "%instagram.com%")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  let url = researchSource?.source_url?.trim() || null;
  if (url) return url;
  const { data: brandSource } = await database
    .from("brand_sources")
    .select("source_url")
    .eq("brand_id", brandId)
    .eq("source_type", "SOCIAL_PROFILE")
    .ilike("source_url", "%instagram.com%")
    .order("fetched_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  url = brandSource?.source_url?.trim() || null;
  return url;
}

function cachedSummary(
  value: unknown,
  expectedPostsProvider?: string,
): InstagramStyleSummary | null {
  const metadata = record(value);
  const summary = record(metadata.onboardingVisualAnalysis);
  if (summary.analysisVersion !== ANALYSIS_VERSION) return null;
  if (
    expectedPostsProvider &&
    textValue(record(metadata.analysisProvider).posts) !==
      expectedPostsProvider
  ) {
    return null;
  }
  const visionAnalysed = numberValue(summary.visionAnalysed);
  if (!visionAnalysed || visionAnalysed <= 0) return null;
  const analysedAt = textValue(summary.analysedAt);
  if (!analysedAt) return null;
  const age = Date.now() - new Date(analysedAt).getTime();
  if (!Number.isFinite(age) || age < 0 || age > ANALYSIS_CACHE_DAYS * 86_400_000)
    return null;
  return summary as unknown as InstagramStyleSummary;
}

async function persistPostSources(input: {
  database: SupabaseClient;
  brandId: string;
  source: "instagram_graph" | "firecrawl_alexandria";
  items: Array<{
    post: InstagramPost;
    analysis: InstagramPostAnalysis | null;
    error: string | null;
  }>;
  analysedAt: string;
}) {
  const rows = input.items.map(({ post, analysis, error }) => ({
    brand_id: input.brandId,
    source_type: "SOCIAL_POST" as const,
    source_url: post.url,
    source_title: `Instagram ${post.mediaType.toLowerCase()}${
      post.takenAt ? ` · ${post.takenAt.slice(0, 10)}` : ""
    }`,
    extracted_text: post.caption ? post.caption.slice(0, 2000) : null,
    content_hash: recordHash(
      `instagram-post:${post.code || post.id || post.url}`,
    ),
    fetched_at: input.analysedAt,
    metadata: {
      source: input.source,
      instagramPostId: post.id,
      code: post.code,
      mediaType: post.mediaType,
      productType: post.productType,
      takenAt: post.takenAt,
      imageUrl: post.imageUrl,
      counts: {
        play: post.playCount,
        like: post.likeCount,
        comment: post.commentCount,
      },
      videoDurationSeconds: post.videoDurationSeconds,
      analysisStatus: analysis ? "COMPLETED" : "FAILED",
      analysisError: error ? error.slice(0, 240) : null,
      analysis,
      analysedAt: input.analysedAt,
      policy: POLICY,
    },
  }));
  if (!rows.length) return;
  const { error } = await input.database
    .from("brand_sources")
    .upsert(rows, { onConflict: "brand_id,source_type,content_hash" });
  if (error) {
    console.warn("Instagram post sources could not be stored", {
      brandId: input.brandId,
      code: error.code,
    });
  }
}

export async function recordInstagramVisualFingerprint(input: {
  database: SupabaseClient;
  workspaceId?: string;
  brandId: string;
  summary: InstagramStyleSummary;
}) {
  if (!input.workspaceId) return;
  try {
    const { data: latest } = await input.database
      .from("brand_fingerprints")
      .select("version,data,source_evidence_ids")
      .eq("brand_id", input.brandId)
      .eq("fingerprint_type", "VISUAL")
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();
    const current = record(latest?.data);
    const colorSystem = record(current.colorSystem);
    const version = (Number(latest?.version) || 0) + 1;
    const { error } = await input.database.from("brand_fingerprints").upsert(
      {
        workspace_id: input.workspaceId,
        brand_id: input.brandId,
        fingerprint_type: "VISUAL",
        version,
        status: "PROVISIONAL",
        data: {
          ...current,
          colorSystem: {
            ...colorSystem,
            instagramPalette: input.summary.palette,
          },
          instagramStyle: input.summary,
        },
        confidence: 0.65,
        source_evidence_ids: Array.isArray(latest?.source_evidence_ids)
          ? latest.source_evidence_ids
          : [],
      },
      { onConflict: "brand_id,fingerprint_type,version" },
    );
    if (error) {
      console.warn("Instagram visual fingerprint could not be stored", {
        brandId: input.brandId,
        code: error.code,
      });
    }
  } catch (error) {
    console.warn("Instagram visual fingerprint could not be stored", {
      brandId: input.brandId,
      reason: error instanceof Error ? error.message : "UNKNOWN",
    });
  }
}

/**
 * Persists an aggregated Instagram style summary into brand_sources and the
 * latest VISUAL brand fingerprint (same shape as onboarding analysis). Safe to
 * call from the Instaloader pipeline as well as the legacy fallback.
 */
export async function persistInstagramStyleSummary(input: {
  database: SupabaseClient;
  workspaceId?: string;
  brandId: string;
  profileUrl: string;
  summary: InstagramStyleSummary;
  provider: string;
  postUrls: string[];
  sourceTitle?: string;
}) {
  const profileHash = recordHash(`instagram-profile:${input.profileUrl}`);
  const analysedAt = input.summary.analysedAt || new Date().toISOString();
  const { error } = await input.database.from("brand_sources").upsert(
    {
      brand_id: input.brandId,
      source_type: "SOCIAL_PROFILE",
      source_url: input.profileUrl,
      source_title:
        input.sourceTitle ?? "Instagram profile — abstract visual analysis",
      extracted_text: null,
      content_hash: profileHash,
      fetched_at: analysedAt,
      metadata: {
        onboardingVisualAnalysis: input.summary,
        postUrls: input.postUrls,
        analysisVersion: ANALYSIS_VERSION,
        analysisProvider: {
          posts: input.provider,
          vision: process.env.GEMINI_API_KEY?.trim()
            ? "gemini_api_with_vertex_fallback"
            : "google_vertex",
          visionModel: geminiModelId(
            process.env.INSTAGRAM_ANALYSIS_VISION_MODEL ||
              "gemini-3.1-flash-lite",
          ),
        },
      },
    },
    { onConflict: "brand_id,source_type,content_hash" },
  );
  if (error) throw error;
  await recordInstagramVisualFingerprint({
    database: input.database,
    workspaceId: input.workspaceId,
    brandId: input.brandId,
    summary: input.summary,
  });
  return { profileHash };
}

/**
 * Optional style analysis for onboarding. If the workspace has an active
 * Instagram connection matching the brand's handle (or the brand has no
 * handle and exactly one connected account), reads the account's own latest
 * 12 posts through the Instagram Graph API. Otherwise falls back to public
 * profile posts through Firecrawl Alexandria. Each image/poster is analysed
 * once with a vision model; per-post sources, the aggregate style profile and
 * the VISUAL brand fingerprint are stored. Fails open for onboarding.
 */
export async function analyseOnboardingInstagramVisuals(input: {
  database: SupabaseClient;
  brandId: string;
  workspaceId?: string;
}): Promise<InstagramStyleSummary | null> {
  if (!isOnboardingInstagramAnalysisEnabled()) return null;
  const env = getServerEnvironment();
  const firecrawlKey = env.FIRECRAWL_API_KEY?.trim();

  const brandProfileUrl = await findInstagramProfileUrl(
    input.database,
    input.brandId,
  );
  const brandHandle = brandProfileUrl
    ? parseInstagramProfileHandle(brandProfileUrl)
    : null;
  const workspaceId =
    input.workspaceId ||
    (await findBrandWorkspaceId(input.database, input.brandId));
  const connectedAccount = workspaceId
    ? await findConnectedInstagramAccount(
        input.database,
        workspaceId,
        brandHandle,
      )
    : null;
  const connectedHandle = normaliseInstagramUsername(
    connectedAccount?.accountName,
  );
  const profileUrl =
    (brandHandle ? brandProfileUrl : null) ??
    (connectedHandle
      ? `https://www.instagram.com/${connectedHandle}/`
      : null);
  if (!profileUrl) return null;
  const handle = brandHandle ?? connectedHandle;
  if (!handle && !connectedAccount) return null;

  const profileHash = recordHash(`instagram-profile:${profileUrl}`);
  const { data: existing } = await input.database
    .from("brand_sources")
    .select("metadata")
    .eq("brand_id", input.brandId)
    .eq("source_type", "SOCIAL_PROFILE")
    .eq("content_hash", profileHash)
    .maybeSingle();
  const preferredProvider = connectedAccount
    ? POSTS_PROVIDER_GRAPH
    : POSTS_PROVIDER_FIRECRAWL;
  const cached = cachedSummary(existing?.metadata, preferredProvider);
  if (cached) return cached;

  let posts: InstagramPost[] = [];
  let postsSource: "instagram_graph" | "firecrawl_alexandria" | null = null;
  if (connectedAccount && workspaceId) {
    try {
      const rows = await fetchConnectedInstagramPosts({
        workspaceId,
        connection: connectedAccount,
      });
      const graphPosts = normaliseInstagramGraphPosts(rows, MAX_POSTS);
      if (graphPosts.length) {
        posts = graphPosts;
        postsSource = "instagram_graph";
      } else {
        console.warn(
          "Connected Instagram returned no analysable posts; trying public fallback",
          { brandId: input.brandId },
        );
      }
    } catch (error) {
      console.warn(
        "Connected Instagram post lookup failed; trying public fallback",
        {
          brandId: input.brandId,
          reason:
            error instanceof Error ? error.message.slice(0, 180) : "UNKNOWN",
        },
      );
    }
  }

  if (!posts.length && connectedAccount) {
    const fallbackCached = cachedSummary(
      existing?.metadata,
      POSTS_PROVIDER_FIRECRAWL,
    );
    if (fallbackCached) return fallbackCached;
  }

  if (!posts.length) {
    if (!firecrawlKey || !handle) return null;
    const collectedRows: unknown[] = [];
    let nextMaxId: string | null = null;
    for (let page = 0; page < 3; page += 1) {
      const payload = await fetchAlexandriaPosts({
        handle,
        apiKey: firecrawlKey,
        nextMaxId,
      });
      collectedRows.push(...extractAlexandriaPostItems(payload));
      if (
        normaliseInstagramPosts(collectedRows, MAX_POSTS).length >= MAX_POSTS
      ) {
        break;
      }
      nextMaxId = extractAlexandriaNextCursor(payload);
      if (!nextMaxId) break;
    }
    posts = normaliseInstagramPosts(collectedRows, MAX_POSTS);
    if (!posts.length) return null;
    postsSource = "firecrawl_alexandria";
  }

  const postsProvider =
    postsSource === "instagram_graph"
      ? POSTS_PROVIDER_GRAPH
      : POSTS_PROVIDER_FIRECRAWL;

  const studioKey = env.GEMINI_API_KEY?.trim() || undefined;
  const vertexKey = env.GOOGLE_API_KEY?.trim();
  const vertexProject = env.GOOGLE_CLOUD_PROJECT?.trim();
  const vertexAuth =
    vertexKey && vertexProject
      ? {
          apiKey: vertexKey,
          project: vertexProject,
          location: env.GOOGLE_CLOUD_LOCATION?.trim() || "global",
        }
      : null;
  const items = await mapWithConcurrency(
    posts,
    VISION_CONCURRENCY,
    async (post) => {
      if (!studioKey && !vertexAuth) {
        return {
          post,
          analysis: null,
          error:
            "GEMINI_API_KEY (or GOOGLE_API_KEY + GOOGLE_CLOUD_PROJECT) is not configured for vision analysis.",
        };
      }
      if (!post.imageUrl) {
        return {
          post,
          analysis: null,
          error: "Post has no image or poster frame.",
        };
      }
      try {
        const analysis = await analysePostWithVision(post, {
          studioApiKey: studioKey,
          vertex: vertexAuth,
          model: env.INSTAGRAM_ANALYSIS_VISION_MODEL,
        });
        return { post, analysis, error: null };
      } catch (error) {
        return {
          post,
          analysis: null,
          error: error instanceof Error ? error.message : "Analysis failed.",
        };
      }
    },
  );

  const analysedAt = new Date().toISOString();
  const summary = aggregateInstagramStyle({
    items,
    analysedAt,
    postsRequested: MAX_POSTS,
  });

  await persistPostSources({
    database: input.database,
    brandId: input.brandId,
    source: postsSource!,
    items,
    analysedAt,
  });

  const { error: profileError } = await input.database
    .from("brand_sources")
    .upsert(
      {
        brand_id: input.brandId,
        source_type: "SOCIAL_PROFILE",
        source_url: profileUrl,
        source_title:
          postsSource === "instagram_graph"
            ? "Connected Instagram profile — abstract visual analysis"
            : "Public Instagram profile — abstract visual analysis",
        extracted_text: null,
        content_hash: profileHash,
        fetched_at: analysedAt,
        metadata: {
          onboardingVisualAnalysis: summary,
          postUrls: posts.map((post) => post.url),
          analysisVersion: ANALYSIS_VERSION,
          analysisProvider: {
            posts: postsProvider,
            ...(postsSource === "instagram_graph" && connectedAccount
              ? {
                  connectedAccountExternalId:
                    connectedAccount.accountExternalId,
                }
              : {}),
            vision: studioKey
              ? vertexAuth
                ? "gemini_api_with_vertex_fallback"
                : "gemini_api"
              : "google_vertex",
            visionModel: geminiModelId(env.INSTAGRAM_ANALYSIS_VISION_MODEL),
          },
        },
      },
      { onConflict: "brand_id,source_type,content_hash" },
    );
  if (profileError) throw profileError;

  await recordInstagramVisualFingerprint({
    database: input.database,
    workspaceId,
    brandId: input.brandId,
    summary,
  });

  return summary;
}
