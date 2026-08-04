import "server-only";

import { randomUUID } from "node:crypto";
import sharp from "sharp";

import { getServerEnvironment } from "@/lib/config/env";
import { zonedDateTimeToUtc } from "@/lib/content/scheduling";
import { getOrCreateWorkspaceSettings } from "@/lib/content/post-service";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { buildStorageKey } from "@/lib/storage/supabase";

const imageMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const videoMimeTypes = new Set(["video/mp4", "video/webm", "video/quicktime"]);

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

type OwnMediaPostDetails = {
  userId: string;
  brandId: string;
  platform: string;
  title: string;
  caption: string;
  hashtags: string;
  scheduledFor?: string;
  intent: string;
};

function validateOwnMediaFile(input: {
  mimeType: string;
  size: number;
  platform?: string;
}) {
  if (!input.size) throw new Error("Choose a photo or video to upload.");
  if (![...imageMimeTypes, ...videoMimeTypes].includes(input.mimeType))
    throw new Error("Use a PNG, JPEG, WebP, MP4, WebM, or MOV file.");
  const isVideo = videoMimeTypes.has(input.mimeType);
  if (input.platform === "TIKTOK" && !isVideo)
    throw new Error("TikTok direct posts currently require a video.");
  const maxBytes = isVideo
    ? getServerEnvironment().MAX_VIDEO_UPLOAD_BYTES
    : 12 * 1024 * 1024;
  if (input.size > maxBytes)
    throw new Error(
      isVideo
        ? "This video is larger than the BrandForge upload limit."
        : "This image is larger than the 12 MB upload limit.",
    );
  return { isVideo, maxBytes };
}

async function getOwnMediaBrand(userId: string, brandId: string) {
  const admin = createSupabaseAdminClient();
  const { data: brand, error } = await admin
    .from("brands")
    .select("id,workspace_id,name")
    .eq("id", brandId)
    .single();
  if (error) throw error;
  await requireWorkspaceAccess(userId, brand.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  return { admin, brand };
}

async function createOwnMediaRecords(
  input: OwnMediaPostDetails & {
    workspaceId: string;
    assetId: string;
    fileName: string;
    isVideo: boolean;
  },
) {
  if (!isOwnMediaPlatform(input.platform))
    throw new Error("Choose Instagram or TikTok.");
  if (!isOwnMediaIntent(input.intent))
    throw new Error("Choose how you want to save this post.");
  if (!input.caption.trim() || input.caption.trim().length > 2200)
    throw new Error("Caption must be between 1 and 2,200 characters.");
  // TikTok photo posts are supported when the workspace has a Zernio TikTok
  // connection; the publisher validates that at publish time.

  const admin = createSupabaseAdminClient();
  const { data: connection, error: connectionError } = await admin
    .from("social_connections")
    .select("id")
    .eq("workspace_id", input.workspaceId)
    .eq("provider", input.platform)
    .eq("status", "ACTIVE")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (connectionError) throw connectionError;
  if (input.intent !== "DRAFT" && !connection)
    throw new Error(
      `Connect an active ${input.platform === "TIKTOK" ? "TikTok" : "Instagram"} account before scheduling.`,
    );
  const settings = await getOrCreateWorkspaceSettings(input.workspaceId);
  let scheduledFor: string | null = null;
  if (input.intent === "SCHEDULE") {
    if (!input.scheduledFor)
      throw new Error("Choose a date and time to schedule this post.");
    const parsed = zonedDateTimeToUtc(input.scheduledFor, settings.timezone);
    if (parsed.getTime() < Date.now() + 5 * 60 * 1000)
      throw new Error(
        "Choose a publishing time at least five minutes from now.",
      );
    scheduledFor = parsed.toISOString();
  }

  const projectId = randomUUID();
  const versionId = randomUUID();
  const title = input.title.trim().slice(0, 90) || input.fileName.slice(0, 90);
  const caption = input.caption.trim();
  const hashtags = hashtagsFrom(input.hashtags);
  try {
    const { error: projectError } = await admin
      .from("creative_projects")
      .insert({
        id: projectId,
        workspace_id: input.workspaceId,
        brand_id: input.brandId,
        title,
        objective: "Publish uploaded media",
        offer: null,
        output_format: input.isVideo ? "INSTAGRAM_STORY" : "INSTAGRAM_PORTRAIT",
        creative_type: input.isVideo ? "SHORT_REEL" : "IMAGE_POST",
        platform: input.platform,
        status: "READY",
        created_by_user_id: input.userId,
      });
    if (projectError) throw projectError;
    const { error: versionError } = await admin
      .from("creative_versions")
      .insert({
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
          mediaType: input.isVideo ? "VIDEO" : "IMAGE",
        },
        template_key: "bold-headline",
        source_image_asset_id: input.assetId,
        final_asset_id: input.assetId,
        output_asset_ids: [input.assetId],
        generation_provider: "customer-upload",
        created_by_user_id: input.userId,
      });
    if (versionError) throw versionError;
    const { error: currentVersionError } = await admin
      .from("creative_projects")
      .update({ current_version_id: versionId })
      .eq("id", projectId);
    if (currentVersionError) throw currentVersionError;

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
        workspace_id: input.workspaceId,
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
            mediaType: input.isVideo ? "VIDEO" : "IMAGE",
            platform: input.platform,
            assetId: input.assetId,
          },
        },
        created_by_user_id: input.userId,
      })
      .select("id")
      .single();
    if (postError) throw postError;
    return {
      projectId,
      postId: post.id,
      publishNow: input.intent === "PUBLISH_NOW",
    };
  } catch (error) {
    await admin
      .from("creative_projects")
      .delete()
      .eq("id", projectId)
      .eq("workspace_id", input.workspaceId);
    throw error;
  }
}

export async function prepareOwnMediaUpload(input: {
  userId: string;
  brandId: string;
  fileName: string;
  mimeType: string;
  size: number;
}) {
  const fileName = input.fileName.trim().slice(0, 180);
  if (!fileName) throw new Error("Choose a photo or video to upload.");
  const { isVideo } = validateOwnMediaFile({
    mimeType: input.mimeType,
    size: input.size,
  });
  const { admin, brand } = await getOwnMediaBrand(input.userId, input.brandId);
  const assetId = randomUUID();
  const bucket = getServerEnvironment().SUPABASE_ASSET_BUCKET;
  const path = buildStorageKey({
    workspaceId: brand.workspace_id,
    brandId: brand.id,
    assetId,
    kind: "uploads",
    fileName,
  });
  const { error: assetError } = await admin.from("assets").insert({
    id: assetId,
    workspace_id: brand.workspace_id,
    brand_id: brand.id,
    type: isVideo ? "UPLOADED_VIDEO" : "REFERENCE_IMAGE",
    source: "UPLOAD",
    storage_bucket: bucket,
    storage_path: path,
    mime_type: input.mimeType,
    width: null,
    height: null,
    file_size_bytes: input.size,
    approval_status: "PENDING",
    eligibility_status: "NEEDS_REVIEW",
    metadata: {
      sourceProvenance: "CUSTOMER_UPLOAD",
      originalName: fileName,
      directPost: true,
      directPostUpload: {
        state: "PENDING",
        createdByUserId: input.userId,
        expectedSize: input.size,
      },
    },
  });
  if (assetError) throw assetError;
  const signed = await admin.storage
    .from(bucket)
    .createSignedUploadUrl(path, { upsert: false });
  if (signed.error || !signed.data) {
    await admin.from("assets").delete().eq("id", assetId);
    throw new Error("BrandForge could not prepare this upload.");
  }
  return {
    assetId,
    bucket,
    path,
    token: signed.data.token,
  };
}

export async function completeOwnMediaPost(
  input: OwnMediaPostDetails & { assetId: string },
) {
  if (!isOwnMediaPlatform(input.platform))
    throw new Error("Choose Instagram or TikTok.");
  if (!isOwnMediaIntent(input.intent))
    throw new Error("Choose how you want to save this post.");
  if (!input.caption.trim() || input.caption.trim().length > 2200)
    throw new Error("Caption must be between 1 and 2,200 characters.");
  const { admin, brand } = await getOwnMediaBrand(input.userId, input.brandId);
  const { data: asset, error: assetError } = await admin
    .from("assets")
    .select(
      "id,workspace_id,brand_id,storage_bucket,storage_path,mime_type,file_size_bytes,approval_status,metadata",
    )
    .eq("id", input.assetId)
    .eq("workspace_id", brand.workspace_id)
    .eq("brand_id", brand.id)
    .eq("source", "UPLOAD")
    .single();
  if (assetError) throw new Error("This upload is no longer available.");
  const metadata =
    asset.metadata && typeof asset.metadata === "object"
      ? (asset.metadata as Record<string, unknown>)
      : {};
  const upload =
    metadata.directPostUpload && typeof metadata.directPostUpload === "object"
      ? (metadata.directPostUpload as Record<string, unknown>)
      : {};
  const originalName = String(metadata.originalName ?? "uploaded-media");
  const expectedPath = buildStorageKey({
    workspaceId: brand.workspace_id,
    brandId: brand.id,
    assetId: asset.id,
    kind: "uploads",
    fileName: originalName,
  });
  if (
    asset.approval_status !== "PENDING" ||
    upload.state !== "PENDING" ||
    upload.createdByUserId !== input.userId ||
    asset.storage_path !== expectedPath ||
    asset.storage_bucket !== getServerEnvironment().SUPABASE_ASSET_BUCKET
  )
    throw new Error("This upload is no longer available.");

  const expectedSize = Number(upload.expectedSize ?? asset.file_size_bytes);
  const { isVideo } = validateOwnMediaFile({
    mimeType: asset.mime_type,
    size: expectedSize,
    platform: input.platform,
  });
  const stored = await admin.storage
    .from(asset.storage_bucket)
    .info(asset.storage_path);
  if (stored.error || !stored.data)
    throw new Error("Wait for the media upload to finish, then try again.");
  if (stored.data.size !== expectedSize)
    throw new Error("The uploaded file size did not match the selected media.");
  if (stored.data.contentType !== asset.mime_type)
    throw new Error("The uploaded file type did not match the selected media.");

  let dimensions: { width: number | null; height: number | null } = {
    width: null,
    height: null,
  };
  if (!isVideo) {
    const downloaded = await admin.storage
      .from(asset.storage_bucket)
      .download(asset.storage_path);
    if (downloaded.error || !downloaded.data)
      throw new Error("The uploaded image could not be checked.");
    const image = Buffer.from(await downloaded.data.arrayBuffer());
    const imageMetadata = await sharp(image, {
      failOn: "error",
      limitInputPixels: 40_000_000,
    }).metadata();
    if (!imageMetadata.width || !imageMetadata.height)
      throw new Error("The image dimensions could not be read.");
    dimensions = {
      width: imageMetadata.width,
      height: imageMetadata.height,
    };
  }

  const claimed = await admin
    .from("assets")
    .update({
      width: dimensions.width,
      height: dimensions.height,
      file_size_bytes: stored.data.size,
      approval_status: "APPROVED",
      eligibility_status: "READY_TO_USE",
      metadata: {
        ...metadata,
        directPostUpload: { ...upload, state: "FINALIZING" },
      },
    })
    .eq("id", asset.id)
    .eq("workspace_id", brand.workspace_id)
    .eq("approval_status", "PENDING")
    .select("id")
    .maybeSingle();
  if (claimed.error || !claimed.data)
    throw new Error("This upload is already being used.");

  try {
    const result = await createOwnMediaRecords({
      ...input,
      workspaceId: brand.workspace_id,
      fileName: originalName,
      isVideo,
    });
    const completed = await admin
      .from("assets")
      .update({
        metadata: {
          ...metadata,
          directPostUpload: {
            ...upload,
            state: "COMPLETE",
            projectId: result.projectId,
            postId: result.postId,
          },
        },
      })
      .eq("id", asset.id)
      .eq("workspace_id", brand.workspace_id);
    if (completed.error) throw completed.error;
    return result;
  } catch (error) {
    await admin
      .from("assets")
      .update({
        approval_status: "PENDING",
        eligibility_status: "NEEDS_REVIEW",
        metadata: {
          ...metadata,
          directPostUpload: { ...upload, state: "PENDING" },
        },
      })
      .eq("id", asset.id)
      .eq("workspace_id", brand.workspace_id);
    throw error;
  }
}

export async function discardOwnMediaUpload(input: {
  userId: string;
  brandId: string;
  assetId: string;
}) {
  const { admin, brand } = await getOwnMediaBrand(input.userId, input.brandId);
  const { data: asset, error } = await admin
    .from("assets")
    .select("id,storage_bucket,storage_path,approval_status,metadata")
    .eq("id", input.assetId)
    .eq("workspace_id", brand.workspace_id)
    .eq("brand_id", brand.id)
    .eq("source", "UPLOAD")
    .maybeSingle();
  if (error) throw error;
  if (!asset || asset.approval_status !== "PENDING") return { removed: false };
  const metadata =
    asset.metadata && typeof asset.metadata === "object"
      ? (asset.metadata as Record<string, unknown>)
      : {};
  const upload =
    metadata.directPostUpload && typeof metadata.directPostUpload === "object"
      ? (metadata.directPostUpload as Record<string, unknown>)
      : {};
  if (upload.createdByUserId !== input.userId) return { removed: false };
  await admin.storage
    .from(asset.storage_bucket)
    .remove([asset.storage_path])
    .catch(() => undefined);
  const removed = await admin
    .from("assets")
    .delete()
    .eq("id", asset.id)
    .eq("workspace_id", brand.workspace_id)
    .eq("approval_status", "PENDING");
  if (removed.error) throw removed.error;
  return { removed: true };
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
  const [
    { data: videoJob, error: videoError },
    { data: sourceVersion, error: versionError },
  ] = await Promise.all([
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
