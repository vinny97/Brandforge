import "server-only";

import { z } from "zod";

import { completeStructuredJson } from "@/lib/ai/structured-completion";
import { buildTikTokSlideHtml } from "@/lib/creatives/tiktok-slideshow/html-slide-templates";
import { TIKTOK_SLIDESHOW_VISUAL_MODES } from "@/lib/creatives/tiktok-slideshow/types";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { buildStaticAdHtml } from "./static-ad-html";
import {
  BUILT_IN_STUDIO_TEMPLATES,
  type StaticAdLayoutKey,
  type StudioCategoryId,
  type StudioTemplateKind,
  type TikTokTextOverlayStyle,
} from "./templates";
import { buildVideoOverlayHtml } from "./video-overlay-html";

const generatedTemplateItemSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(4)
    .max(64)
    .regex(/^[a-z0-9-]+$/),
  kind: z.enum(["SLIDESHOW", "VIDEO_OVERLAY", "STATIC_AD", "AI_UGC"]),
  category: z.enum([
    "video_hooks",
    "chats",
    "text_lists",
    "static_ads",
    "ai_creators",
    "photo_story",
    "comparison",
  ]),
  name: z.string().trim().min(3).max(60),
  shortLabel: z.string().trim().min(2).max(22),
  tagline: z.string().trim().min(10).max(150),
  hookFormula: z.string().trim().min(8).max(180),
  defaultPlatform: z.enum(["TIKTOK", "INSTAGRAM"]),
  // Format-specific fields
  visualMode: z.enum(TIKTOK_SLIDESHOW_VISUAL_MODES).optional(),
  slideCount: z.number().int().min(3).max(7).optional(),
  durationSeconds: z.union([z.literal(8), z.literal(10), z.literal(15), z.literal(30)]).optional(),
  overlayStyle: z
    .enum(["classic_outline", "white_box", "subtitle_pill"])
    .optional(),
  sampleOverlayText: z.string().trim().min(8).max(220).optional(),
  brollPrompt: z.string().trim().min(12).max(320).optional(),
  layoutKey: z
    .enum(["us_vs_them", "product_callouts", "review_card", "bold_offer"])
    .optional(),
  staticBullets: z.array(z.string().trim().min(3).max(64)).max(3).optional(),
  staticCta: z.string().trim().min(3).max(40).optional(),
});

export const dailyStudioBatchSchema = z.object({
  templates: z.array(generatedTemplateItemSchema).min(1).max(10),
});

export type GeneratedStudioTemplateCandidate = z.infer<
  typeof generatedTemplateItemSchema
>;

const BANNED_BUZZWORDS = [
  "elevate",
  "game-changer",
  "game changer",
  "unlock",
  "revolutionize",
  "seamless",
  "guaranteed results",
  "10x your",
];

const SYSTEM_PROMPT = [
  "You are BrandForge's Studio curator designing fresh, trending TikTok and Instagram templates for everyday small business owners (not marketers).",
  "Every template must feel native, scroll-stopping, and immediately understandable in plain English.",
  "Follow these strict rules:",
  "- Return the exact requested mix of formats: 2 SLIDESHOW, 1 VIDEO_OVERLAY, 1 STATIC_AD, 1 AI_UGC (for a 5-template batch).",
  "- Never repeat or closely paraphrase any existing slug or hook formula provided in the user prompt.",
  "- Use the SLIDE mindset: hooks are about the viewer or a relatable everyday moment (not corporate self-promo).",
  "- Use plain human language. Never use buzzwords ('elevate', 'unlock', 'game-changer', 'seamless', 'revolutionize') or em-dashes.",
  "- Honesty Gate: never include invented dollar amounts, fake percentages, fake ratings, or made-up testimonials in hookFormula or sampleOverlayText.",
  "- Use `{brand}` or `[brand]` as placeholders so any business can personalize the template.",
  "- Slugs must be lowercase kebab-case (e.g. `video-late-night-packing`, `notes-sunday-reset`).",
].join("\n");

/**
 * Curated fallback pool used when no LLM API key is configured (e.g. local dev/tests)
 * or to top up a batch if any candidate fails deduplication/quality checks.
 */
export const CURATED_DAILY_TEMPLATE_POOL: GeneratedStudioTemplateCandidate[] = [
  {
    slug: "notes-sunday-reset-checklist",
    kind: "SLIDESHOW",
    category: "chats",
    name: "Sunday Reset Notes",
    shortLabel: "Sunday Reset",
    tagline: "Save-worthy iPhone Notes weekly reset checklist with your brand woven in.",
    hookFormula: "my 10-minute sunday reset so monday feels calm",
    defaultPlatform: "TIKTOK",
    visualMode: "iphone_notes",
    slideCount: 5,
    sampleOverlayText: "10-minute sunday reset checklist",
  },
  {
    slug: "chat-group-recommendation",
    kind: "SLIDESHOW",
    category: "chats",
    name: "Group Chat Drop",
    shortLabel: "Group Chat",
    tagline: "Casual group chat screenshot where someone shares the one find everyone asks for.",
    hookFormula: "dropping this in the group chat before i forget",
    defaultPlatform: "TIKTOK",
    visualMode: "whatsapp_chat",
    slideCount: 5,
    sampleOverlayText: "wait where did you get that? literally {brand}",
  },
  {
    slug: "video-packing-orders-pov",
    kind: "VIDEO_OVERLAY",
    category: "video_hooks",
    name: "Packing Orders POV",
    shortLabel: "Packing Orders",
    tagline: "Satisfying hands-packing-an-order clip with a candid small-business caption.",
    hookFormula: "packing today's orders while answering the question everyone asks about [brand]",
    defaultPlatform: "TIKTOK",
    durationSeconds: 15,
    overlayStyle: "classic_outline",
    sampleOverlayText:
      "packing orders today and honestly the best feeling is when people tell us {brand} saved them hours this week",
    brollPrompt:
      "Warm sunlit tabletop vertical 9:16 smartphone video of hands neatly wrapping and packing a small business order in kraft paper with twine, authentic founder studio lighting",
  },
  {
    slug: "static-daily-routine-upgrade",
    kind: "STATIC_AD",
    category: "static_ads",
    name: "Daily Routine Upgrade",
    shortLabel: "Routine Upgrade",
    tagline: "Clean 4:5 editorial product card showing 3 small ways your brand simplifies the day.",
    hookFormula: "what makes [brand] worth keeping in your daily routine",
    defaultPlatform: "INSTAGRAM",
    layoutKey: "product_callouts",
    staticBullets: [
      "Takes under 5 minutes to start",
      "Built for real daily routines",
      "No bloated extras you never use",
    ],
    staticCta: "Try {brand}",
  },
  {
    slug: "ugc-weekend-switch-story",
    kind: "AI_UGC",
    category: "ai_creators",
    name: "Weekend Switch Story",
    shortLabel: "Weekend Switch",
    tagline: "Friendly creator talking-head clip sharing a calm, realistic weekend switch.",
    hookFormula: "tried switching to [brand] over the weekend — here is what changed",
    defaultPlatform: "TIKTOK",
    durationSeconds: 15,
    overlayStyle: "subtitle_pill",
    sampleOverlayText:
      "tried switching to {brand} over the weekend and honestly i wish we had done it months ago",
  },
  {
    slug: "plain-text-quiet-reminder",
    kind: "SLIDESHOW",
    category: "text_lists",
    name: "Quiet Reminder Card",
    shortLabel: "Quiet Reminder",
    tagline: "Minimal white card with one bold accent line people screenshot and repost.",
    hookFormula: "friendly reminder you do not need to overcomplicate [topic]",
    defaultPlatform: "TIKTOK",
    visualMode: "plain_text_highlight",
    slideCount: 5,
    sampleOverlayText: "friendly reminder you do not need to overcomplicate this",
  },
  {
    slug: "video-golden-hour-drive",
    kind: "VIDEO_OVERLAY",
    category: "video_hooks",
    name: "Golden Hour Window POV",
    shortLabel: "Golden Hour",
    tagline: "Warm sunset window B-roll paired with a short, relatable storytime overlay.",
    hookFormula: "the tiny shift that made my whole week feel lighter",
    defaultPlatform: "TIKTOK",
    durationSeconds: 10,
    overlayStyle: "white_box",
    sampleOverlayText:
      "the tiny shift that made our whole week feel lighter: letting {brand} handle the repetitive stuff",
    brollPrompt:
      "Peaceful vertical 9:16 smartphone footage of golden hour sunlight streaming across a clean desk and window curtains swaying gently, calm authentic aesthetic",
  },
  {
    slug: "static-before-after-checklist",
    kind: "STATIC_AD",
    category: "static_ads",
    name: "Old Routine vs. New",
    shortLabel: "Old vs. New",
    tagline: "Two-column comparison contrasting the stressful old routine against your brand.",
    hookFormula: "How it used to feel vs. how it feels with [brand]",
    defaultPlatform: "INSTAGRAM",
    layoutKey: "us_vs_them",
    staticBullets: [
      "Calm, repeatable workflow",
      "Ready when you need it",
      "Clear from day one",
    ],
    staticCta: "See {brand}",
  },
];

function normalizeText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function passesQualityAndHonestyGate(
  candidate: GeneratedStudioTemplateCandidate,
  existingSlugs: Set<string>,
  existingHooks: Set<string>,
): { ok: boolean; reason?: string } {
  if (existingSlugs.has(candidate.slug.toLowerCase())) {
    return { ok: false, reason: "duplicate_slug" };
  }

  const normalizedHook = normalizeText(candidate.hookFormula);
  if (existingHooks.has(normalizedHook)) {
    return { ok: false, reason: "duplicate_hook" };
  }

  const combinedCopy = `${candidate.name} ${candidate.tagline} ${candidate.hookFormula} ${candidate.sampleOverlayText ?? ""}`.toLowerCase();
  for (const buzzword of BANNED_BUZZWORDS) {
    if (combinedCopy.includes(buzzword)) {
      return { ok: false, reason: `banned_buzzword:${buzzword}` };
    }
  }

  // Smoke-test HTML rendering so broken templates can never enter the catalog
  try {
    if (candidate.kind === "SLIDESHOW") {
      const html = buildTikTokSlideHtml({
        visualMode: candidate.visualMode ?? "tiktok_white_box",
        role: "hook",
        slideNumber: 1,
        totalSlides: candidate.slideCount ?? 5,
        headline: candidate.hookFormula,
        textPosition: "middle",
        brandName: "BrandForge",
        colors: {
          primary: "#18181B",
          accent: "#EA5837",
          dark: "#141318",
          light: "#FAF9F7",
        },
      });
      if (!html.includes("<!doctype html>")) {
        return { ok: false, reason: "slideshow_render_failed" };
      }
    } else if (
      candidate.kind === "VIDEO_OVERLAY" ||
      candidate.kind === "AI_UGC"
    ) {
      const html = buildVideoOverlayHtml({
        overlayStyle:
          (candidate.overlayStyle as TikTokTextOverlayStyle | undefined) ??
          "classic_outline",
        overlayText: candidate.sampleOverlayText ?? candidate.hookFormula,
        brandName: "BrandForge",
        sceneLabel: candidate.shortLabel,
        durationSeconds: candidate.durationSeconds ?? 15,
        audioMode: "ambient",
        palette: {
          bgFrom: "#2B241E",
          bgVia: "#564334",
          bgTo: "#161311",
          accent: "#EA5837",
        },
        isAiCreator: candidate.kind === "AI_UGC",
      });
      if (!html.includes("<!doctype html>")) {
        return { ok: false, reason: "video_render_failed" };
      }
    } else if (candidate.kind === "STATIC_AD") {
      const html = buildStaticAdHtml({
        layoutKey:
          (candidate.layoutKey as StaticAdLayoutKey | undefined) ??
          "product_callouts",
        aspectRatio: "4:5",
        brandName: "BrandForge",
        badge: candidate.shortLabel,
        headline: candidate.hookFormula,
        subheadline: candidate.tagline,
        bullets: candidate.staticBullets ?? [
          "Simple to start",
          "Consistent quality",
          "Built for daily use",
        ],
        cta: candidate.staticCta ?? "Try BrandForge",
        accentColor: "#EA5837",
      });
      if (!html.includes("<!doctype html>")) {
        return { ok: false, reason: "static_ad_render_failed" };
      }
    }
  } catch {
    return { ok: false, reason: "render_smoke_test_threw" };
  }

  return { ok: true };
}

export type DailyStudioGenerationResult = {
  requested: number;
  generated: number;
  inserted: number;
  persisted: boolean;
  source: "llm" | "curated_fallback";
  provider?: string;
  model?: string;
  templates: GeneratedStudioTemplateCandidate[];
  skipped: Array<{ slug: string; reason: string }>;
};

export async function generateDailyStudioTemplates(options?: {
  count?: number;
  autoPublish?: boolean;
  dryRun?: boolean;
}): Promise<DailyStudioGenerationResult> {
  const count = Math.max(1, Math.min(10, options?.count ?? 5));
  const autoPublish = options?.autoPublish ?? true;
  const dryRun = options?.dryRun ?? false;

  const existingSlugs = new Set<string>(
    BUILT_IN_STUDIO_TEMPLATES.map((t) => t.slug.toLowerCase()),
  );
  const existingHooks = new Set<string>(
    BUILT_IN_STUDIO_TEMPLATES.map((t) => normalizeText(t.hookFormula)),
  );

  // Pull existing DB slugs/hooks so daily runs never repeat prior rows
  let dbAvailable = false;
  if (!dryRun) {
    try {
      const database = createSupabaseAdminClient();
      const { data, error } = await database
        .from("studio_templates")
        .select("slug,hook_formula")
        .is("workspace_id", null)
        .limit(500);

      if (!error && data) {
        dbAvailable = true;
        for (const row of data) {
          if (row.slug) existingSlugs.add(String(row.slug).toLowerCase());
          if (row.hook_formula) {
            existingHooks.add(normalizeText(String(row.hook_formula)));
          }
        }
      }
    } catch {
      dbAvailable = false;
    }
  }

  let rawCandidates: GeneratedStudioTemplateCandidate[] = [];
  let source: "llm" | "curated_fallback" = "curated_fallback";
  let provider: string | undefined;
  let model: string | undefined;

  try {
    const completion = await completeStructuredJson({
      schema: dailyStudioBatchSchema,
      schemaName: "daily_studio_templates",
      system: SYSTEM_PROMPT,
      user: {
        requestedCount: count,
        requiredMix:
          count === 5
            ? { SLIDESHOW: 2, VIDEO_OVERLAY: 1, STATIC_AD: 1, AI_UGC: 1 }
            : { balancedAcrossAllFourKinds: true },
        dateIso: new Date().toISOString().slice(0, 10),
        existingSlugsSample: Array.from(existingSlugs).slice(-60),
        existingHooksSample: Array.from(existingHooks).slice(-40),
        availableVisualModes: TIKTOK_SLIDESHOW_VISUAL_MODES,
      },
    });
    rawCandidates = completion.data.templates;
    source = "llm";
    provider = completion.provider;
    model = completion.model;
  } catch {
    rawCandidates = [...CURATED_DAILY_TEMPLATE_POOL];
    source = "curated_fallback";
  }

  const accepted: GeneratedStudioTemplateCandidate[] = [];
  const skipped: Array<{ slug: string; reason: string }> = [];

  const tryAccept = (candidate: GeneratedStudioTemplateCandidate) => {
    if (accepted.length >= count) return;
    const verdict = passesQualityAndHonestyGate(
      candidate,
      existingSlugs,
      existingHooks,
    );
    if (!verdict.ok) {
      skipped.push({
        slug: candidate.slug,
        reason: verdict.reason ?? "rejected",
      });
      return;
    }
    existingSlugs.add(candidate.slug.toLowerCase());
    existingHooks.add(normalizeText(candidate.hookFormula));
    accepted.push(candidate);
  };

  for (const candidate of rawCandidates) {
    tryAccept(candidate);
  }

  // Top up from curated pool if LLM returned fewer valid items than requested
  if (accepted.length < count) {
    for (const fallback of CURATED_DAILY_TEMPLATE_POOL) {
      tryAccept(fallback);
    }
  }

  let inserted = 0;
  let persisted = false;

  if (!dryRun && dbAvailable && accepted.length > 0) {
    try {
      const database = createSupabaseAdminClient();
      const rows = accepted.map((item, idx) => ({
        workspace_id: null,
        slug: item.slug,
        kind: item.kind as StudioTemplateKind,
        category: item.category as Exclude<StudioCategoryId, "all">,
        name: item.name,
        short_label: item.shortLabel,
        tagline: item.tagline,
        hook_formula: item.hookFormula,
        default_platform: item.defaultPlatform,
        is_featured: idx === 0,
        is_active: autoPublish,
        sort_order: 25 + idx,
        config_json: {
          generatedBy: "daily-studio-cron",
          generatedAt: new Date().toISOString(),
          defaultVisualMode: item.visualMode ?? null,
          defaultSlideCount: item.slideCount ?? 5,
          defaultDurationSeconds: item.durationSeconds ?? 15,
          defaultOverlayStyle: item.overlayStyle ?? "classic_outline",
          sampleOverlayText: item.sampleOverlayText ?? item.hookFormula,
          brollPrompt: item.brollPrompt ?? null,
          layoutKey: item.layoutKey ?? null,
          staticBullets: item.staticBullets ?? null,
          staticCta: item.staticCta ?? null,
        },
        updated_at: new Date().toISOString(),
      }));

      const { data, error } = await database
        .from("studio_templates")
        .insert(rows)
        .select("id");

      if (!error && data) {
        inserted = data.length;
        persisted = true;
      }
    } catch {
      persisted = false;
    }
  }

  return {
    requested: count,
    generated: accepted.length,
    inserted,
    persisted,
    source,
    provider,
    model,
    templates: accepted,
    skipped,
  };
}
