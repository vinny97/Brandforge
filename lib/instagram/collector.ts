import "server-only";

import { readFile } from "node:fs/promises";
import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";

import { getServerEnvironment } from "@/lib/config/env";
import {
  INSTAGRAM_STYLE_ANALYSIS_VERSION,
  aggregateInstagramStyle,
  analyseInstagramPostVisual,
  instagramPostAnalysisSchema,
  persistInstagramStyleSummary,
  type InstagramMediaType,
  type InstagramPost,
  type InstagramPostAnalysis,
  type InstagramStyleSummary,
} from "@/lib/onboarding/instagram-visual-analysis";
import { convertImageToBlueprint } from "@/lib/templates/vision-blueprint-converter";
import { saveInstagramDerivedTemplate } from "@/lib/instagram/derived-templates";
import { collectInstaloaderProfilePosts } from "@/lib/instagram/instaloader";
import { canonicalInstagramProfileUrl } from "@/lib/instagram/resolve-profile";

const MEDIA_BUCKET = "instagram-media";

export type InstagramSyncMode = "DAILY" | "ONBOARDING" | "MANUAL";

export type InstagramSyncResult = {
  profileId: string;
  handle: string;
  profileUrl: string;
  postsFetched: number;
  postsUpserted: number;
  postsAnalysed: number;
  templatesCreated: number;
  templatesSkipped: number;
  styleSummary: InstagramStyleSummary | null;
  runId: string | null;
};

type PostRow = {
  id: string;
  shortcode: string;
  instagram_post_id: string | null;
  permalink: string | null;
  caption: string | null;
  media_type: InstagramMediaType;
  product_type: string | null;
  taken_at: string | null;
  media_storage_path: string | null;
  media_mime_type: string | null;
  media_width: number | null;
  media_height: number | null;
  video_duration_seconds: number | null;
  like_count: number | null;
  comment_count: number | null;
  play_count: number | null;
  analysis_status: string;
  analysis: unknown;
  analysis_version: string | null;
  metadata: unknown;
};

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function rowToInstagramPost(row: PostRow): InstagramPost {
  const metadata = record(row.metadata);
  return {
    id: row.instagram_post_id || row.shortcode,
    code: row.shortcode,
    url:
      row.permalink ||
      `https://www.instagram.com/p/${row.shortcode}/`,
    caption: row.caption ?? "",
    mediaType: row.media_type,
    productType: row.product_type,
    takenAt: row.taken_at,
    imageUrl:
      typeof metadata.imageUrl === "string" ? metadata.imageUrl : null,
    videoDurationSeconds: numberOrNull(row.video_duration_seconds),
    playCount: numberOrNull(row.play_count),
    likeCount: numberOrNull(row.like_count),
    commentCount: numberOrNull(row.comment_count),
  };
}

async function downloadMediaBytes(
  database: SupabaseClient,
  storagePath: string | null,
): Promise<Buffer | null> {
  if (!storagePath) return null;
  try {
    const { data, error } = await database.storage
      .from(MEDIA_BUCKET)
      .download(storagePath);
    if (error || !data) return null;
    return Buffer.from(await data.arrayBuffer());
  } catch {
    return null;
  }
}

async function processPostImage(input: {
  database: SupabaseClient;
  workspaceId: string;
  brandId: string;
  handle: string;
  shortcode: string;
  localPath: string | null;
  fallbackWidth: number | null;
  fallbackHeight: number | null;
}): Promise<{
  bytes: Buffer | null;
  storagePath: string | null;
  mimeType: string | null;
  width: number | null;
  height: number | null;
}> {
  if (!input.localPath) {
    return {
      bytes: null,
      storagePath: null,
      mimeType: null,
      width: input.fallbackWidth,
      height: input.fallbackHeight,
    };
  }
  try {
    const raw = await readFile(input.localPath);
    const rotated = sharp(raw).rotate();
    const info = await rotated.metadata();
    const converted = await sharp(raw)
      .rotate()
      .resize({
        width: 1600,
        height: 2000,
        fit: "inside",
        withoutEnlargement: true,
      })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 88 })
      .toBuffer();
    const convertedMeta = await sharp(converted).metadata();
    const safeShortcode = input.shortcode.replace(/[^a-zA-Z0-9._-]/g, "_");
    const storagePath = `${input.workspaceId}/${input.brandId}/${input.handle}/${safeShortcode}.jpg`;
    const { error } = await input.database.storage
      .from(MEDIA_BUCKET)
      .upload(storagePath, converted, {
        contentType: "image/jpeg",
        upsert: true,
      });
    if (error) {
      console.warn("Instagram post media upload failed", {
        shortcode: input.shortcode,
        message: error.message,
      });
    }
    return {
      bytes: converted,
      storagePath: error ? null : storagePath,
      mimeType: "image/jpeg",
      width: convertedMeta.width ?? info.width ?? input.fallbackWidth,
      height: convertedMeta.height ?? info.height ?? input.fallbackHeight,
    };
  } catch (error) {
    console.warn("Instagram post image processing failed", {
      shortcode: input.shortcode,
      reason: error instanceof Error ? error.message.slice(0, 160) : "UNKNOWN",
    });
    return {
      bytes: null,
      storagePath: null,
      mimeType: null,
      width: input.fallbackWidth,
      height: input.fallbackHeight,
    };
  }
}

/**
 * Downloads and stores the newest posts for one Instagram handle via
 * Instaloader, analyses the newest N posts for visual/caption style, persists
 * the aggregate style profile for future generation, and derives reusable
 * workspace-scoped stored_layered templates from the analysed posts.
 */
export async function syncInstagramProfilePosts(input: {
  database: SupabaseClient;
  workspaceId: string;
  brandId: string;
  handle: string;
  profileUrl?: string;
  count?: number;
  analysisCount?: number;
  templateLimit?: number;
  mode?: InstagramSyncMode;
  workDir?: string;
  timeoutMs?: number;
}): Promise<InstagramSyncResult> {
  const env = getServerEnvironment();
  const handle = input.handle.replace(/^@/, "").trim().toLowerCase();
  const profileUrl =
    input.profileUrl?.trim() || canonicalInstagramProfileUrl(handle);
  const count = Math.max(
    1,
    Math.min(input.count ?? env.INSTAGRAM_HARVEST_COUNT, 50),
  );
  const analysisCount = Math.max(
    1,
    Math.min(input.analysisCount ?? env.INSTAGRAM_STYLE_ANALYSIS_POSTS, 20),
  );
  const templateLimit = Math.max(
    0,
    Math.min(input.templateLimit ?? env.INSTAGRAM_DERIVED_TEMPLATE_LIMIT, 10),
  );
  const mode = input.mode ?? "DAILY";
  const database = input.database;

  const { data: profileRow, error: profileError } = await database
    .from("instagram_profiles")
    .upsert(
      {
        workspace_id: input.workspaceId,
        brand_id: input.brandId,
        handle,
        profile_url: profileUrl,
        status: "ACTIVE",
        last_error: null,
      },
      { onConflict: "brand_id,handle" },
    )
    .select("id")
    .single();
  if (profileError || !profileRow?.id) {
    throw new Error(
      `Could not store Instagram profile @${handle}: ${profileError?.message ?? "unknown error"}`,
    );
  }
  const profileId = String(profileRow.id);

  const startedAt = new Date().toISOString();
  let runId: string | null = null;
  try {
    const { data: run } = await database
      .from("instagram_harvest_runs")
      .insert({
        workspace_id: input.workspaceId,
        brand_id: input.brandId,
        profile_id: profileId,
        mode,
        status: "RUNNING",
        started_at: startedAt,
      })
      .select("id")
      .single();
    if (run?.id) runId = String(run.id);
  } catch {
    // Run auditing is best-effort and must never block harvesting.
  }

  let collected: Awaited<ReturnType<typeof collectInstaloaderProfilePosts>> | null =
    null;
  try {
    collected = await collectInstaloaderProfilePosts({
      handle,
      count,
      workDir: input.workDir,
      timeoutMs: input.timeoutMs ?? env.INSTAGRAM_HARVEST_TIMEOUT_MS,
    });

    if (collected.profile) {
      const profileData = collected.profile;
      await database
        .from("instagram_profiles")
        .update({
          instagram_user_id: profileData.userId,
          full_name: profileData.fullName,
          biography: profileData.biography,
          followers: profileData.followers,
          following: profileData.following,
          post_count: profileData.postCount,
          is_private: profileData.isPrivate,
          is_verified: profileData.isVerified,
        })
        .eq("id", profileId);
    }

    const localBytes = new Map<string, Buffer>();
    let postsUpserted = 0;

    for (const post of collected.posts) {
      const processedImage = await processPostImage({
        database,
        workspaceId: input.workspaceId,
        brandId: input.brandId,
        handle,
        shortcode: post.shortcode,
        localPath: post.localImagePaths[0] ?? null,
        fallbackWidth: post.width,
        fallbackHeight: post.height,
      });
      if (processedImage.bytes) {
        localBytes.set(post.shortcode, processedImage.bytes);
      }

      const row: Record<string, unknown> = {
        workspace_id: input.workspaceId,
        brand_id: input.brandId,
        profile_id: profileId,
        instagram_post_id: post.mediaId,
        shortcode: post.shortcode,
        permalink: post.url,
        caption: post.caption || null,
        media_type: post.mediaType,
        product_type: post.productType,
        taken_at: post.takenAt,
        video_duration_seconds: post.videoDurationSeconds,
        like_count: post.likeCount,
        comment_count: post.commentCount,
        play_count: post.playCount,
        metadata: {
          source: "instaloader",
          isVideo: post.isVideo,
          imageUrl: post.imageUrl,
          imageUrlExpires: true,
          localImageCount: post.localImagePaths.length,
        },
      };
      if (processedImage.storagePath) {
        row.media_storage_path = processedImage.storagePath;
        row.media_mime_type = processedImage.mimeType;
      }
      if (processedImage.width) row.media_width = processedImage.width;
      if (processedImage.height) row.media_height = processedImage.height;

      const { error: postError } = await database
        .from("instagram_posts")
        .upsert(row, { onConflict: "profile_id,shortcode" });
      if (postError) {
        console.warn("Instagram post upsert failed", {
          shortcode: post.shortcode,
          message: postError.message,
        });
      } else {
        postsUpserted += 1;
      }
    }

    const { data: rowsData, error: rowsError } = await database
      .from("instagram_posts")
      .select(
        "id,shortcode,instagram_post_id,permalink,caption,media_type,product_type,taken_at,media_storage_path,media_mime_type,media_width,media_height,video_duration_seconds,like_count,comment_count,play_count,analysis_status,analysis,analysis_version,metadata",
      )
      .eq("profile_id", profileId)
      .order("taken_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(Math.max(count, analysisCount));
    if (rowsError) throw new Error(rowsError.message);
    const rows = ((rowsData ?? []) as PostRow[]).slice(0, count);
    const newestRows = rows.slice(0, analysisCount);

    let postsAnalysed = 0;
    const analyses = new Map<string, InstagramPostAnalysis | null>();

    for (const row of newestRows) {
      const existingAnalysis =
        row.analysis_status === "COMPLETED" &&
        row.analysis_version === INSTAGRAM_STYLE_ANALYSIS_VERSION
          ? instagramPostAnalysisSchema.safeParse(row.analysis)
          : null;
      if (existingAnalysis?.success) {
        analyses.set(row.id, existingAnalysis.data);
        continue;
      }
      let imageBytes = localBytes.get(row.shortcode) ?? null;
      if (!imageBytes) {
        imageBytes = await downloadMediaBytes(database, row.media_storage_path);
      }
      try {
        const parsed = await analyseInstagramPostVisual({
          post: rowToInstagramPost(row),
          imageBytes: imageBytes ?? undefined,
          mimeType: row.media_mime_type ?? "image/jpeg",
        });
        analyses.set(row.id, parsed);
        postsAnalysed += 1;
        const { error } = await database
          .from("instagram_posts")
          .update({
            analysis: parsed,
            analysis_status: "COMPLETED",
            analysis_version: INSTAGRAM_STYLE_ANALYSIS_VERSION,
            analysed_at: new Date().toISOString(),
            analysis_error: null,
          })
          .eq("id", row.id);
        if (error) {
          console.warn("Instagram post analysis could not be saved", {
            postId: row.id,
            message: error.message,
          });
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message.slice(0, 240) : "Analysis failed";
        analyses.set(row.id, null);
        await database
          .from("instagram_posts")
          .update({
            analysis_status: "FAILED",
            analysis_error: message,
            analysis_version: INSTAGRAM_STYLE_ANALYSIS_VERSION,
            analysed_at: new Date().toISOString(),
          })
          .eq("id", row.id);
      }
    }

    let styleSummary: InstagramStyleSummary | null = null;
    if (newestRows.length) {
      styleSummary = aggregateInstagramStyle({
        items: newestRows.map((row) => ({
          post: rowToInstagramPost(row),
          analysis: analyses.get(row.id) ?? null,
        })),
        postsRequested: analysisCount,
      });
      await persistInstagramStyleSummary({
        database,
        workspaceId: input.workspaceId,
        brandId: input.brandId,
        profileUrl,
        summary: styleSummary,
        provider: "instaloader",
        postUrls: newestRows
          .map((row) => row.permalink)
          .filter((url): url is string => Boolean(url)),
        sourceTitle: "Instagram profile — Instaloader style analysis",
      });
    }

    let templatesCreated = 0;
    let templatesSkipped = 0;
    if (templateLimit > 0 && newestRows.length) {
      const { data: existingTemplates } = await database
        .from("instagram_derived_templates")
        .select("source_post_id")
        .eq("brand_id", input.brandId)
        .neq("status", "ARCHIVED");
      const alreadyDerived = new Set(
        (existingTemplates ?? [])
          .map((row) => row.source_post_id)
          .filter((id): id is string => Boolean(id)),
      );
      const eligible = newestRows.filter(
        (row) =>
          !alreadyDerived.has(row.id) &&
          (localBytes.has(row.shortcode) || Boolean(row.media_storage_path)),
      );
      for (const row of eligible) {
        if (templatesCreated >= templateLimit) break;
        try {
          const imageBytes =
            localBytes.get(row.shortcode) ??
            (await downloadMediaBytes(database, row.media_storage_path));
          if (!imageBytes) {
            templatesSkipped += 1;
            continue;
          }
          const extraction = await convertImageToBlueprint({
            imageBytes: new Uint8Array(imageBytes),
            mimeType: row.media_mime_type ?? "image/jpeg",
            referenceId: row.id,
          });
          await saveInstagramDerivedTemplate({
            database,
            workspaceId: input.workspaceId,
            brandId: input.brandId,
            sourcePostId: row.id,
            handle,
            shortcode: row.shortcode,
            sourceUrl: row.permalink,
            extraction,
          });
          templatesCreated += 1;
        } catch (error) {
          templatesSkipped += 1;
          console.warn("Instagram derived template failed", {
            postId: row.id,
            reason:
              error instanceof Error ? error.message.slice(0, 200) : "UNKNOWN",
          });
        }
      }
    }

    const completedAt = new Date().toISOString();
    await database
      .from("instagram_profiles")
      .update({
        last_synced_at: completedAt,
        last_error: null,
        status: "ACTIVE",
        profile_url: profileUrl,
      })
      .eq("id", profileId);

    if (runId) {
      await database
        .from("instagram_harvest_runs")
        .update({
          status: "COMPLETED",
          posts_fetched: collected.posts.length,
          posts_upserted: postsUpserted,
          posts_analysed: postsAnalysed,
          templates_created: templatesCreated,
          summary: {
            analysisCount,
            templateLimit,
            templatesSkipped,
            style: styleSummary,
          },
          completed_at: completedAt,
        })
        .eq("id", runId);
    }

    return {
      profileId,
      handle,
      profileUrl,
      postsFetched: collected.posts.length,
      postsUpserted,
      postsAnalysed,
      templatesCreated,
      templatesSkipped,
      styleSummary,
      runId,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message.slice(0, 500) : "Instagram sync failed";
    await database
      .from("instagram_profiles")
      .update({ last_error: message })
      .eq("id", profileId);
    if (runId) {
      await database
        .from("instagram_harvest_runs")
        .update({
          status: "FAILED",
          error: message,
          completed_at: new Date().toISOString(),
        })
        .eq("id", runId);
    }
    throw error;
  } finally {
    await collected?.cleanup();
  }
}
