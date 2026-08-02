import "server-only";

import { randomUUID } from "node:crypto";
import sharp from "sharp";

import { getServerEnvironment } from "@/lib/config/env";
import { zonedDateTimeToUtc } from "@/lib/content/scheduling";
import { getOrCreateWorkspaceSettings } from "@/lib/content/post-service";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";

const imageMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const videoMimeTypes = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);

export type OwnMediaPlatform = "INSTAGRAM" | "TIKTOK";
export type OwnMediaIntent = "DRAFT" | "SCHEDULE" | "PUBLISH_NOW";

function hashtagsFrom(value: string) {
  return value
    .split(/[\s,]+/)
    .map((tag) => tag.trim())
    .filter(Boolean)
    .map((tag) => (tag.startsWith("#") ? tag : `#${tag}`));
}

function isOwnMediaPlatform(value: string): value is OwnMediaPlatform {
  return value === "INSTAGRAM" || value === "TIKTOK";
}

function isOwnMediaIntent(value: string): value is OwnMediaIntent {
  return ["DRAFT", "SCHEDULE", "PUBLISH_NOW"].includes(value);
}

export async function createOwnMediaPost(input: {
  userId: string;
  brandId: string;
  platform: string;
  title: string;
  caption: string;
  hashtags: string;
  scheduledFor?: string;
  intent: string;
  file: File;
}) {
  if (!isOwnMediaPlatform(input.platform))
    throw new Error("Choose Instagram or TikTok.");
  if (!isOwnMediaIntent(input.intent))
    throw new Error("Choose how you want to save this post.");
  if (!input.file.size) throw new Error("Choose a photo or video to upload.");
  if (![...imageMimeTypes, ...videoMimeTypes].includes(input.file.type))
    throw new Error("Use a PNG, JPEG, WebP, MP4, WebM, or MOV file.");
  if (!input.caption.trim() || input.caption.trim().length > 2200)
    throw new Error("Caption must be between 1 and 2,200 characters.");
  const isVideo = videoMimeTypes.has(input.file.type);
  if (isVideo && input.platform === "TIKTOK") {
    // TikTok's Content Posting API accepts video only for this direct flow.
  } else if (isVideo && input.platform !== "INSTAGRAM") {
    throw new Error("This video platform is not supported yet.");
  }
  if (input.platform === "TIKTOK" && !isVideo)
    throw new Error("TikTok direct posts currently require a video.");
  const maxBytes = isVideo
    ? getServerEnvironment().MAX_VIDEO_UPLOAD_BYTES
    : 12 * 1024 * 1024;
  if (input.file.size > maxBytes)
    throw new Error(
      isVideo
        ? "This video is larger than the BrandForge upload limit."
        : "This image is larger than the 12 MB upload limit.",
    );

  const admin = createSupabaseAdminClient();
  const { data: brand, error: brandError } = await admin
    .from("brands")
    .select("id,workspace_id,name")
    .eq("id", input.brandId)
    .single();
  if (brandError) throw brandError;
  await requireWorkspaceAccess(input.userId, brand.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);

  let dimensions: { width: number | null; height: number | null } = {
    width: null,
    height: null,
  };
  const bytes = Buffer.from(await input.file.arrayBuffer());
  if (!isVideo) {
    const metadata = await sharp(bytes, { failOn: "error" }).metadata();
    if (!metadata.width || !metadata.height)
      throw new Error("The image dimensions could not be read.");
    dimensions = { width: metadata.width, height: metadata.height };
  }

  const projectId = randomUUID();
  const assetId = randomUUID();
  const storage = new SupabaseAssetStorage();
  const stored = await storage.upload({
    workspaceId: brand.workspace_id,
    brandId: brand.id,
    projectId,
    assetId,
    kind: "uploads",
    bytes,
    mimeType: input.file.type,
    fileName: input.file.name,
  });
  try {
    const { error: assetError } = await admin.from("assets").insert({
      id: assetId,
      workspace_id: brand.workspace_id,
      brand_id: brand.id,
      type: isVideo ? "UPLOADED_VIDEO" : "REFERENCE_IMAGE",
      source: "UPLOAD",
      storage_bucket: stored.bucket,
      storage_path: stored.path,
      mime_type: input.file.type,
      width: dimensions.width,
      height: dimensions.height,
      file_size_bytes: bytes.byteLength,
      approval_status: "APPROVED",
      eligibility_status: "READY_TO_USE",
      metadata: {
        sourceProvenance: "CUSTOMER_UPLOAD",
        originalName: input.file.name.slice(0, 180),
        directPost: true,
      },
    });
    if (assetError) throw assetError;

    const title = input.title.trim().slice(0, 90) || input.file.name.slice(0, 90);
    const caption = input.caption.trim();
    const hashtags = hashtagsFrom(input.hashtags);
    const { error: projectError } = await admin.from("creative_projects").insert({
      id: projectId,
      workspace_id: brand.workspace_id,
      brand_id: brand.id,
      title,
      objective: "Publish uploaded media",
      offer: null,
      output_format: isVideo ? "INSTAGRAM_STORY" : "INSTAGRAM_PORTRAIT",
      creative_type: isVideo ? "SHORT_REEL" : "IMAGE_POST",
      platform: input.platform,
      status: "READY",
      created_by_user_id: input.userId,
    });
    if (projectError) throw projectError;

    const versionId = randomUUID();
    const { error: versionError } = await admin.from("creative_versions").insert({
      id: versionId,
      project_id: projectId,
      version_number: 1,
      change_type: "UPLOADED_MEDIA",
      headline: title,
      supporting_copy: null,
      call_to_action: "See more",
      caption,
      hashtags,
      creative_brief: {
        objective: "Publish uploaded media",
        source: "customer_upload",
        mediaType: isVideo ? "VIDEO" : "IMAGE",
      },
      template_key: "bold-headline",
      source_image_asset_id: assetId,
      final_asset_id: assetId,
      output_asset_ids: [assetId],
      generation_provider: "customer-upload",
      created_by_user_id: input.userId,
    });
    if (versionError) throw versionError;
    const { error: currentVersionError } = await admin
      .from("creative_projects")
      .update({ current_version_id: versionId })
      .eq("id", projectId);
    if (currentVersionError) throw currentVersionError;

    const { data: connection, error: connectionError } = await admin
      .from("social_connections")
      .select("id")
      .eq("workspace_id", brand.workspace_id)
      .eq("provider", input.platform)
      .eq("status", "ACTIVE")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (connectionError) throw connectionError;
    if (input.intent !== "DRAFT" && !connection)
      throw new Error(`Connect an active ${input.platform === "TIKTOK" ? "TikTok" : "Instagram"} account before scheduling.`);
    const settings = await getOrCreateWorkspaceSettings(brand.workspace_id);
    let scheduledFor: string | null = null;
    if (input.intent === "SCHEDULE") {
      if (!input.scheduledFor)
        throw new Error("Choose a date and time to schedule this post.");
      const parsed = zonedDateTimeToUtc(input.scheduledFor, settings.timezone);
      if (parsed.getTime() < Date.now() + 5 * 60 * 1000)
        throw new Error("Choose a publishing time at least five minutes from now.");
      scheduledFor = parsed.toISOString();
    }
    const status =
      input.intent === "PUBLISH_NOW"
        ? "APPROVED"
        : input.intent === "SCHEDULE"
          ? settings.approval_required
            ? "NEEDS_APPROVAL"
            : "SCHEDULED"
          : "DRAFT";
    const { data: post, error: postError } = await admin
      .from("social_posts")
      .insert({
        workspace_id: brand.workspace_id,
        project_id: projectId,
        version_id: versionId,
        connection_id: connection?.id ?? null,
        status,
        caption,
        hashtags,
        scheduled_for: scheduledFor,
        is_autopilot: false,
        metadata: {
          directMedia: {
            mediaType: isVideo ? "VIDEO" : "IMAGE",
            platform: input.platform,
            assetId,
          },
        },
        created_by_user_id: input.userId,
      })
      .select("id")
      .single();
    if (postError) throw postError;
    return { projectId, postId: post.id, publishNow: input.intent === "PUBLISH_NOW" };
  } catch (error) {
    await storage.delete({ path: stored.path }).catch(() => undefined);
    throw error;
  }
}

/** Turns a finished BrandForge/Remotion Reel into its own publishable post. */
export async function createPostFromAiReel(input: {
  userId: string;
  sourceProjectId: string;
  videoJobId: string;
}) {
  const admin = createSupabaseAdminClient();
  const { data: sourceProject, error: sourceProjectError } = await admin
    .from("creative_projects")
    .select("id,workspace_id,brand_id,title,objective,offer")
    .eq("id", input.sourceProjectId)
    .single();
  if (sourceProjectError) throw sourceProjectError;
  await requireWorkspaceAccess(input.userId, sourceProject.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  const [{ data: videoJob, error: videoError }, { data: sourceVersion, error: versionError }] =
    await Promise.all([
      admin
        .from("ai_video_jobs")
        .select("id,status,product_type,output_asset_id")
        .eq("id", input.videoJobId)
        .eq("project_id", sourceProject.id)
        .single(),
      admin
        .from("creative_versions")
        .select("headline,caption,hashtags")
        .eq("project_id", sourceProject.id)
        .order("version_number", { ascending: false })
        .limit(1)
        .single(),
    ]);
  if (videoError) throw videoError;
  if (versionError) throw versionError;
  if (
    videoJob.status !== "SUCCEEDED" ||
    videoJob.product_type !== "REEL" ||
    !videoJob.output_asset_id
  )
    throw new Error("This Reel is not ready to post yet.");
  const { data: videoAsset, error: assetError } = await admin
    .from("assets")
    .select("id,mime_type")
    .eq("id", videoJob.output_asset_id)
    .eq("workspace_id", sourceProject.workspace_id)
    .single();
  if (assetError) throw assetError;
  if (!videoAsset.mime_type.startsWith("video/"))
    throw new Error("The finished Reel file is unavailable.");

  const { data: existingPost, error: existingPostError } = await admin
    .from("social_posts")
    .select("id,project_id")
    .eq("workspace_id", sourceProject.workspace_id)
    .contains("metadata", { sourceVideoJobId: videoJob.id })
    .not("status", "eq", "CANCELLED")
    .limit(1)
    .maybeSingle();
  if (existingPostError) throw existingPostError;
  if (existingPost)
    return { projectId: existingPost.project_id, postId: existingPost.id };

  const projectId = randomUUID();
  const versionId = randomUUID();
  const title = `${sourceProject.title.slice(0, 75)} Reel`;
  const { error: projectError } = await admin.from("creative_projects").insert({
    id: projectId,
    workspace_id: sourceProject.workspace_id,
    brand_id: sourceProject.brand_id,
    title,
    objective: sourceProject.objective,
    offer: sourceProject.offer,
    output_format: "INSTAGRAM_STORY",
    creative_type: "SHORT_REEL",
    platform: "INSTAGRAM",
    status: "READY",
    created_by_user_id: input.userId,
  });
  if (projectError) throw projectError;
  const { error: createdVersionError } = await admin
    .from("creative_versions")
    .insert({
      id: versionId,
      project_id: projectId,
      version_number: 1,
      change_type: "AI_REEL_EXPORT",
      headline: sourceVersion.headline,
      supporting_copy: null,
      call_to_action: "See more",
      caption: sourceVersion.caption,
      hashtags: sourceVersion.hashtags,
      creative_brief: { source: "brandforge_remotion_reel" },
      template_key: "bold-headline",
      source_image_asset_id: videoAsset.id,
      final_asset_id: videoAsset.id,
      output_asset_ids: [videoAsset.id],
      generation_provider: "remotion",
      created_by_user_id: input.userId,
    });
  if (createdVersionError) throw createdVersionError;
  const { error: currentVersionError } = await admin
    .from("creative_projects")
    .update({ current_version_id: versionId })
    .eq("id", projectId);
  if (currentVersionError) throw currentVersionError;

  const [settings, connectionResult] = await Promise.all([
    getOrCreateWorkspaceSettings(sourceProject.workspace_id),
    admin
      .from("social_connections")
      .select("id")
      .eq("workspace_id", sourceProject.workspace_id)
      .eq("provider", "INSTAGRAM")
      .eq("status", "ACTIVE")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (connectionResult.error) throw connectionResult.error;
  const status = settings.approval_required ? "NEEDS_APPROVAL" : "APPROVED";
  const { data: post, error: postError } = await admin
    .from("social_posts")
    .insert({
      workspace_id: sourceProject.workspace_id,
      project_id: projectId,
      version_id: versionId,
      connection_id: connectionResult.data?.id ?? null,
      status,
      caption: sourceVersion.caption,
      hashtags: sourceVersion.hashtags,
      is_autopilot: false,
      metadata: {
        directMedia: {
          mediaType: "VIDEO",
          platform: "INSTAGRAM",
          assetId: videoAsset.id,
          source: "BRANDFORGE_REMOTION_REEL",
        },
        sourceProjectId: sourceProject.id,
        sourceVideoJobId: videoJob.id,
      },
      created_by_user_id: input.userId,
    })
    .select("id")
    .single();
  if (postError) throw postError;
  return { projectId, postId: post.id };
}
