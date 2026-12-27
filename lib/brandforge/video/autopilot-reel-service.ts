import { randomUUID } from "node:crypto";
import { readFile, rm } from "node:fs/promises";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createVideoCreativeRenderer } from "@/lib/brandforge/video/factory";
import { ensureDefaultReelAudioUrl } from "@/lib/brandforge/video/default-bgm";
import { buildReelInputFromScrapedBrand } from "@/lib/brandforge/video/scraped-reel-builder";
import type { ReelInput } from "@/lib/brandforge/video/types";
import { writeBackOnboardingPreviewItem } from "@/lib/onboarding/preview-writeback";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";

export const REEL_CAPABLE_PROVIDERS = new Set([
  "INSTAGRAM",
  "TIKTOK",
  "YOUTUBE",
  "FACEBOOK",
]);

export function isReelCapableProvider(provider: string): boolean {
  return REEL_CAPABLE_PROVIDERS.has(provider.toUpperCase());
}

export function resolveAutopilotReelsPerWeek(input: {
  postsPerWeek: number;
  contentPreferences?: unknown;
}): number {
  const postsPerWeek = Math.max(1, Math.min(7, input.postsPerWeek));
  const prefs =
    input.contentPreferences && typeof input.contentPreferences === "object"
      ? (input.contentPreferences as Record<string, unknown>)
      : {};
  const raw = prefs.reelsPerWeek;
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return Math.max(0, Math.min(3, postsPerWeek, Math.round(raw)));
  }
  // Default: mix 1 HyperFrames reel into plans with 2+ posts/week.
  return postsPerWeek >= 2 ? 1 : 0;
}

export function selectReelSlotIndices(input: {
  totalNewSlots: number;
  reelsToSchedule: number;
}): Set<number> {
  const result = new Set<number>();
  const { totalNewSlots, reelsToSchedule } = input;
  if (totalNewSlots <= 0 || reelsToSchedule <= 0) return result;
  const count = Math.min(totalNewSlots, reelsToSchedule);
  if (count === 1) {
    result.add(Math.floor(totalNewSlots / 2));
    return result;
  }
  for (let i = 0; i < count; i += 1) {
    const idx = Math.min(
      totalNewSlots - 1,
      Math.round(((i + 0.5) * totalNewSlots) / count - 0.5),
    );
    result.add(idx);
  }
  return result;
}

export function resolveAutopilotReelComposition(input: {
  evidenceType?: string | null;
  narrativeType?: string | null;
}): ReelInput["composition"] {
  const evidenceType = (input.evidenceType ?? "").toUpperCase();
  const narrative = (input.narrativeType ?? "").toLowerCase();
  if (narrative.includes("tip") || narrative.includes("list") || narrative.includes("how")) {
    return "three_quick_tips";
  }
  if (evidenceType === "OFFER" || evidenceType === "PROMOTION") {
    return "animated_offer";
  }
  if (evidenceType === "SERVICE") {
    return "service_spotlight";
  }
  return "product_spotlight";
}

function clampWords(text: string, maxChars: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return clean;
  const truncated = clean.slice(0, maxChars - 1);
  const lastSpace = truncated.lastIndexOf(" ");
  return (lastSpace > 12 ? truncated.slice(0, lastSpace) : truncated).trim() + "…";
}

export function buildAutopilotReelBeats(input: {
  brandName: string;
  headline?: string | null;
  caption?: string | null;
  offer?: string | null;
  topic?: string | null;
  callToAction?: string | null;
}): {
  beats: Array<{ headline: string; body?: string; durationSeconds?: number }>;
  callToAction: string;
} {
  const hookHeadline = clampWords(
    input.headline?.trim() || input.topic?.trim() || input.brandName,
    46,
  );
  const sentences = (input.caption ?? "")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter((s) => s.length >= 12);

  const beat1Body = clampWords(
    sentences[0] || input.offer?.trim() || `Discover what ${input.brandName} brings to your week.`,
    90,
  );
  const beat2Headline = clampWords(
    input.topic?.trim() && input.topic.trim() !== hookHeadline
      ? input.topic.trim()
      : "Why it works",
    44,
  );
  const beat2Body = clampWords(
    sentences[1] ||
      input.offer?.trim() ||
      `Built with care by ${input.brandName} for real results.`,
    90,
  );
  const beat3Headline = clampWords(`With ${input.brandName}`, 44);
  const beat3Body = clampWords(
    sentences[2] || "Ready when you are — see what is waiting for you.",
    90,
  );

  const beats = [
    { headline: hookHeadline, body: beat1Body, durationSeconds: 3.5 },
    { headline: beat2Headline, body: beat2Body, durationSeconds: 3.5 },
    { headline: beat3Headline, body: beat3Body, durationSeconds: 3.5 },
  ];

  const callToAction = clampWords(input.callToAction?.trim() || "Learn more", 32);
  return { beats, callToAction };
}

export async function runAutopilotReelGeneration(input: {
  database: SupabaseClient;
  projectId: string;
  userId: string;
  jobId: string;
}): Promise<Record<string, unknown>> {
  const { database, projectId, userId, jobId } = input;
  const storage = new SupabaseAssetStorage();

  const { data: project, error: projectError } = await database
    .from("creative_projects")
    .select(
      "id,workspace_id,brand_id,title,objective,offer,platform,output_format,creative_type,current_version_id",
    )
    .eq("id", projectId)
    .single();
  if (projectError || !project) {
    throw projectError ?? new Error("Reel project not found.");
  }

  const [
    { data: brand, error: brandError },
    { data: version, error: versionError },
    { data: imageAssets, error: assetsError },
  ] = await Promise.all([
    database
      .from("brands")
      .select(
        "id,name,short_description,default_call_to_action,primary_colour,secondary_colour,accent_colour,dark_background_colour,light_background_colour,heading_font,body_font,logo_asset_id",
      )
      .eq("id", project.brand_id)
      .single(),
    database
      .from("creative_versions")
      .select("id,headline,call_to_action,caption,creative_brief,generation_metadata")
      .eq("project_id", projectId)
      .order("version_number", { ascending: false })
      .limit(1)
      .maybeSingle(),
    database
      .from("assets")
      .select("id,storage_path,source,approval_status,eligibility_status,is_preferred,mime_type")
      .eq("workspace_id", project.workspace_id)
      .eq("brand_id", project.brand_id)
      .eq("do_not_use", false)
      .like("mime_type", "image/%")
      .in("source", ["WEBSITE_IMPORT", "UPLOAD"])
      .order("is_preferred", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(24),
  ]);

  if (brandError || !brand) throw brandError ?? new Error("Brand not found.");
  if (versionError) throw versionError;
  if (assetsError) throw assetsError;

  // Prefer APPROVED + READY_TO_USE assets, falling back to any non-UNSUITABLE scraped website photos.
  const usableAssets = (imageAssets ?? []).filter(
    (asset) =>
      Boolean(asset.storage_path) &&
      asset.eligibility_status !== "UNSUITABLE" &&
      asset.approval_status !== "REJECTED",
  );
  const approvedFirst = [
    ...usableAssets.filter(
      (asset) =>
        asset.approval_status === "APPROVED" &&
        asset.eligibility_status === "READY_TO_USE",
    ),
    ...usableAssets.filter(
      (asset) =>
        !(
          asset.approval_status === "APPROVED" &&
          asset.eligibility_status === "READY_TO_USE"
        ),
    ),
  ].slice(0, 8);

  const scrapedImageUrls: string[] = [];
  for (const asset of approvedFirst) {
    if (!asset.storage_path) continue;
    try {
      const signed = await storage.createSignedUrl({
        path: asset.storage_path,
        expiresIn: 60 * 60,
      });
      if (signed) scrapedImageUrls.push(signed);
    } catch {
      // Skip unreadable asset and continue with remaining scraped media.
    }
  }

  let logoUrl: string | null = null;
  if (brand.logo_asset_id) {
    const { data: logoAsset } = await database
      .from("assets")
      .select("storage_path")
      .eq("id", brand.logo_asset_id)
      .maybeSingle();
    if (logoAsset?.storage_path) {
      logoUrl = await storage
        .createSignedUrl({ path: logoAsset.storage_path, expiresIn: 60 * 60 })
        .catch(() => null);
    }
  }

  const brief =
    version?.creative_brief && typeof version.creative_brief === "object"
      ? (version.creative_brief as Record<string, unknown>)
      : {};
  const evidence =
    brief.evidence && typeof brief.evidence === "object"
      ? (brief.evidence as Record<string, unknown>)
      : {};
  const variety =
    brief.varietyAssignment && typeof brief.varietyAssignment === "object"
      ? (brief.varietyAssignment as Record<string, unknown>)
      : {};

  const { beats, callToAction } = buildAutopilotReelBeats({
    brandName: brand.name,
    headline: version?.headline ?? project.title,
    caption: version?.caption ?? project.offer ?? brand.short_description,
    offer: project.offer ?? brand.short_description,
    topic: typeof evidence.topic === "string" ? evidence.topic : project.objective,
    callToAction:
      version?.call_to_action ?? brand.default_call_to_action ?? "Learn more",
  });

  const audioUrl = await ensureDefaultReelAudioUrl().catch(() => null);
  const reelInput = buildReelInputFromScrapedBrand({
    brandName: brand.name,
    logoUrl,
    colours: {
      background: brand.light_background_colour ?? "#FAF9F7",
      foreground: brand.dark_background_colour ?? "#18181B",
      accent: brand.accent_colour ?? brand.primary_colour ?? "#EA5837",
      secondary: brand.secondary_colour ?? "#52525B",
    },
    fonts: {
      heading: brand.heading_font,
      body: brand.body_font,
    },
    scrapedImageUrls,
    composition: resolveAutopilotReelComposition({
      evidenceType: typeof evidence.type === "string" ? evidence.type : null,
      narrativeType:
        typeof variety.narrativeType === "string" ? variety.narrativeType : null,
    }),
    motionStyle: "premium",
    beats,
    callToAction,
    audioUrl,
    fps: 30,
  });

  const renderer = createVideoCreativeRenderer();
  const rendered = await renderer.renderReel(reelInput);

  const outputAssetId = randomUUID();
  let uploadedBucket: string;
  let uploadedPath: string;
  let fileSizeBytes: number;

  try {
    const bytes = await readFile(rendered.path);
    fileSizeBytes = bytes.byteLength;
    const uploaded = await storage.upload({
      workspaceId: project.workspace_id,
      brandId: project.brand_id,
      projectId: project.id,
      assetId: outputAssetId,
      kind: "final",
      bytes,
      mimeType: "video/mp4",
      fileName: ".mp4",
    });
    uploadedBucket = uploaded.bucket;
    uploadedPath = uploaded.path;
  } finally {
    await rm(rendered.path, { force: true }).catch(() => undefined);
  }

  const { error: assetInsertError } = await database.from("assets").insert({
    id: outputAssetId,
    workspace_id: project.workspace_id,
    brand_id: project.brand_id,
    type: "FINAL_VIDEO",
    source: "RENDERED",
    storage_bucket: uploadedBucket,
    storage_path: uploadedPath,
    mime_type: "video/mp4",
    file_size_bytes: fileSizeBytes,
    width: 1080,
    height: 1920,
    metadata: {
      renderer: "HYPERFRAMES",
      jobId,
      projectId,
      durationFrames: rendered.durationFrames,
      fps: rendered.fps,
      scrapedImageCount: scrapedImageUrls.length,
    },
  });
  if (assetInsertError) throw assetInsertError;

  let versionId = version?.id ?? project.current_version_id;
  if (versionId) {
    const existingMeta =
      version?.generation_metadata &&
      typeof version.generation_metadata === "object"
        ? (version.generation_metadata as Record<string, unknown>)
        : {};
    const { error: versionUpdateError } = await database
      .from("creative_versions")
      .update({
        final_asset_id: outputAssetId,
        output_asset_ids: [outputAssetId],
        generation_provider: "hyperframes",
        generation_metadata: {
          ...existingMeta,
          renderEngine: "hyperframes",
          scrapedImageCount: scrapedImageUrls.length,
          reelComposition: reelInput.composition,
          durationSeconds: Number(
            (rendered.durationFrames / rendered.fps).toFixed(2),
          ),
        },
      })
      .eq("id", versionId);
    if (versionUpdateError) throw versionUpdateError;
  } else {
    versionId = randomUUID();
    const { error: versionInsertError } = await database
      .from("creative_versions")
      .insert({
        id: versionId,
        project_id: project.id,
        version_number: 1,
        change_type: "AUTOPILOT_VARIANT",
        template_key: "autopilot_reel",
        headline: beats[0]?.headline ?? project.title,
        supporting_copy: beats[0]?.body ?? null,
        call_to_action: callToAction,
        caption: project.offer ?? brand.short_description ?? project.title,
        hashtags: [],
        creative_brief: {
          provider: "hyperframes",
          headline: beats[0]?.headline ?? project.title,
          callToAction,
          source: "autopilot-reel",
        },
        final_asset_id: outputAssetId,
        output_asset_ids: [outputAssetId],
        generation_provider: "hyperframes",
        created_by_user_id: userId,
      });
    if (versionInsertError) throw versionInsertError;
  }

  const { error: projectUpdateError } = await database
    .from("creative_projects")
    .update({
      status: "READY",
      current_version_id: versionId,
    })
    .eq("id", project.id);
  if (projectUpdateError) throw projectUpdateError;

  await database
    .from("autopilot_content_variants")
    .update({ status: "READY" })
    .eq("project_id", project.id);

  await writeBackOnboardingPreviewItem(database, {
    projectId: project.id,
    versionId,
    finalAssetId: outputAssetId,
    headline: beats[0]?.headline ?? project.title,
    caption:
      version?.caption ??
      project.offer ??
      brand.short_description ??
      project.title,
    cta: callToAction,
    generationStatus: "MEDIA_READY",
  });

  return {
    projectId: project.id,
    versionId,
    assetId: outputAssetId,
    renderEngine: "hyperframes",
    durationFrames: rendered.durationFrames,
    fps: rendered.fps,
    scrapedImageCount: scrapedImageUrls.length,
  };
}
