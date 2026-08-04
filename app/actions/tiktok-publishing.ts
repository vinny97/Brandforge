"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import {
  getCurrentWorkspace,
  requireWorkspaceAccess,
} from "@/lib/auth/workspace-access";
import { getServerEnvironment } from "@/lib/config/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { assertInternalTestPublishingDisabled } from "@/lib/internal-testing/access";
import {
  getTikTokPublishStatus,
  publishTikTokVideo,
  tiktokStatusFromProviderResponse,
} from "@/lib/social/tiktok-publisher";

const privacyLevels = new Set([
  "PUBLIC_TO_EVERYONE",
  "MUTUAL_FOLLOW_FRIENDS",
  "FOLLOWER_OF_CREATOR",
  "SELF_ONLY",
] as const);

type TikTokPrivacyLevel =
  | "PUBLIC_TO_EVERYONE"
  | "MUTUAL_FOLLOW_FRIENDS"
  | "FOLLOWER_OF_CREATOR"
  | "SELF_ONLY";

function uploadError(message: string) {
  return `/app/tiktok-publish?error=${encodeURIComponent(message)}`;
}

function fileExtension(fileName: string, mimeType: string) {
  const nameExtension = fileName.split(".").pop()?.toLowerCase();
  if (
    nameExtension === "mp4" ||
    nameExtension === "webm" ||
    nameExtension === "mov"
  )
    return nameExtension;
  return mimeType === "video/webm" ? "webm" : "mp4";
}

export async function publishTikTokVideoNow(formData: FormData) {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership)
    redirect(uploadError("Create or join a workspace before publishing."));
  await requireWorkspaceAccess(user.id, membership.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  await assertInternalTestPublishingDisabled(membership.workspace_id);

  const file = formData.get("video");
  const caption = String(formData.get("caption") ?? "").trim();
  const privacyLevel = String(formData.get("privacyLevel") ?? "SELF_ONLY");
  const confirmed = formData.get("confirmPublish") === "on";
  if (!(file instanceof File) || file.size === 0)
    redirect(uploadError("Choose an MP4, WebM or MOV video to publish."));
  if (!caption || caption.length > 2200)
    redirect(uploadError("Caption must be between 1 and 2,200 characters."));
  if (!privacyLevels.has(privacyLevel as TikTokPrivacyLevel))
    redirect(uploadError("Choose a valid TikTok visibility setting."));
  if (!confirmed)
    redirect(uploadError("Confirm that you want to publish this video."));
  if (!new Set(["video/mp4", "video/webm", "video/quicktime"]).has(file.type))
    redirect(uploadError("Use an MP4, WebM or MOV video file."));
  if (file.size > getServerEnvironment().MAX_VIDEO_UPLOAD_BYTES)
    redirect(
      uploadError("This video is larger than the BrandForge upload limit."),
    );

  const admin = createSupabaseAdminClient();
  const { data: connection } = await admin
    .from("social_connections")
    .select("id,composio_connected_account_id,metadata")
    .eq("workspace_id", membership.workspace_id)
    .eq("provider", "TIKTOK")
    .eq("status", "ACTIVE")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!connection?.composio_connected_account_id)
    redirect(
      uploadError("Connect an active TikTok account before publishing."),
    );

  const extension = fileExtension(file.name, file.type);
  const storagePath = `workspaces/${membership.workspace_id}/tiktok/${randomUUID()}.${extension}`;
  const { error: storageError } = await admin.storage
    .from(getServerEnvironment().SUPABASE_ASSET_BUCKET)
    .upload(storagePath, new Uint8Array(await file.arrayBuffer()), {
      contentType: file.type,
      upsert: false,
      cacheControl: "3600",
    });
  if (storageError)
    redirect(uploadError("The video could not be saved. Please try again."));

  const { data: signed, error: signedError } = await admin.storage
    .from(getServerEnvironment().SUPABASE_ASSET_BUCKET)
    .createSignedUrl(storagePath, 60 * 60 * 24);
  if (signedError || !signed?.signedUrl)
    redirect(uploadError("BrandForge could not prepare the video for TikTok."));

  const settings = {
    privacyLevel: privacyLevel as TikTokPrivacyLevel,
    disableComment: formData.get("disableComment") === "on",
    disableDuet: formData.get("disableDuet") === "on",
    disableStitch: formData.get("disableStitch") === "on",
  };
  try {
    const published = await publishTikTokVideo({
      workspaceId: membership.workspace_id,
      connectedAccountId: connection.composio_connected_account_id,
      videoUrl: signed.signedUrl,
      caption,
      connectionMetadata: connection.metadata,
      ...settings,
    });
    const { error } = await admin.from("tiktok_publishing_jobs").insert({
      workspace_id: membership.workspace_id,
      connection_id: connection.id,
      created_by_user_id: user.id,
      storage_path: storagePath,
      file_name: file.name,
      caption,
      privacy_level: settings.privacyLevel,
      disable_comment: settings.disableComment,
      disable_duet: settings.disableDuet,
      disable_stitch: settings.disableStitch,
      composio_publish_id: published.publishId,
      provider_response: published.response,
    });
    if (error) throw error;
  } catch (error) {
    await admin.storage
      .from(getServerEnvironment().SUPABASE_ASSET_BUCKET)
      .remove([storagePath]);
    const message =
      error instanceof Error
        ? error.message
        : "TikTok could not start the publish request.";
    redirect(uploadError(message.slice(0, 300)));
  }
  revalidatePath("/app/tiktok-publish");
  redirect("/app/tiktok-publish?published=processing");
}

export async function refreshTikTokPublishJob(jobId: string) {
  const user = await requireUser();
  const admin = createSupabaseAdminClient();
  const { data: job, error } = await admin
    .from("tiktok_publishing_jobs")
    .select("id,workspace_id,connection_id,composio_publish_id")
    .eq("id", jobId)
    .single();
  if (error || !job) throw error ?? new Error("TikTok publish job not found.");
  await requireWorkspaceAccess(user.id, job.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  if (!job.composio_publish_id)
    throw new Error("This TikTok publish job has no tracking identifier.");
  const { data: connection } = await admin
    .from("social_connections")
    .select("composio_connected_account_id,metadata")
    .eq("id", job.connection_id)
    .single();
  if (!connection?.composio_connected_account_id)
    throw new Error("Reconnect TikTok before checking this post.");
  try {
    const response = await getTikTokPublishStatus({
      workspaceId: job.workspace_id,
      connectedAccountId: connection.composio_connected_account_id,
      publishId: job.composio_publish_id,
      connectionMetadata: connection.metadata,
    });
    const mapped = tiktokStatusFromProviderResponse(response);
    const status =
      mapped === "PUBLISHED"
        ? "SUCCEEDED"
        : mapped === "FAILED"
          ? "FAILED"
          : "PROCESSING";
    await admin
      .from("tiktok_publishing_jobs")
      .update({
        status,
        provider_response: response,
        error_message:
          status === "FAILED"
            ? "TikTok did not complete this publish request. Check the TikTok response and try again."
            : null,
      })
      .eq("id", job.id);
  } catch (publishError) {
    await admin
      .from("tiktok_publishing_jobs")
      .update({
        status: "FAILED",
        error_message:
          publishError instanceof Error
            ? publishError.message.slice(0, 900)
            : "TikTok status check failed.",
      })
      .eq("id", job.id);
  }
  revalidatePath("/app/tiktok-publish");
}
