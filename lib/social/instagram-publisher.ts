import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import {
  createInstagramMediaContainer,
  getInstagramMediaPermalink,
  publishInstagramMediaContainer,
} from "@/lib/social/composio";
import { relationOne } from "@/lib/supabase/relations";

function messageFromError(error: unknown) {
  return error instanceof Error
    ? error.message.slice(0, 900)
    : "Instagram publishing failed.";
}

export async function publishSocialPost(postId: string) {
  const admin = createSupabaseAdminClient();
  const { data: post, error } = await admin
    .from("social_posts")
    .select(
      "*, social_connections(id,status,account_external_id,composio_connected_account_id), creative_versions(id,final_asset_id,assets!creative_versions_final_asset_id_fkey(storage_path))",
    )
    .eq("id", postId)
    .single();
  if (error || !post) throw error ?? new Error("Post not found.");
  if (post.status === "PUBLISHED") return post;
  if (!["APPROVED", "SCHEDULED", "FAILED", "PUBLISHING"].includes(post.status))
    throw new Error("Approve this post before publishing it.");

  let connection = relationOne(post.social_connections);
  if (!connection) {
    const { data } = await admin
      .from("social_connections")
      .select("id,status,account_external_id,composio_connected_account_id")
      .eq("workspace_id", post.workspace_id)
      .eq("provider", "INSTAGRAM")
      .eq("status", "ACTIVE")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    connection = data;
  }
  if (
    !connection ||
    connection.status !== "ACTIVE" ||
    !connection.account_external_id ||
    !connection.composio_connected_account_id
  )
    throw new Error("Connect and verify Instagram before publishing.");

  const version = relationOne(post.creative_versions);
  const asset = relationOne(version?.assets);
  if (!asset?.storage_path)
    throw new Error("This post has no publishable image.");

  const currentMetadata = (post.metadata ?? {}) as Record<string, unknown>;
  let containerId =
    typeof currentMetadata.instagramContainerId === "string"
      ? currentMetadata.instagramContainerId
      : undefined;

  await admin
    .from("social_posts")
    .update({
      status: "PUBLISHING",
      scheduled_for: post.scheduled_for ?? new Date().toISOString(),
      connection_id: connection.id,
      publish_attempts: post.publish_attempts + 1,
      failure_reason: null,
    })
    .eq("id", post.id);

  try {
    if (!containerId) {
      const imageUrl = await new SupabaseAssetStorage().createSignedUrl({
        path: asset.storage_path,
        expiresIn: 60 * 60,
      });
      containerId = await createInstagramMediaContainer({
        connectedAccountId: connection.composio_connected_account_id,
        instagramUserId: connection.account_external_id,
        imageUrl,
        caption: [post.caption, ...(post.hashtags ?? [])]
          .filter(Boolean)
          .join("\n\n"),
      });
      await admin
        .from("social_posts")
        .update({
          metadata: { ...currentMetadata, instagramContainerId: containerId },
        })
        .eq("id", post.id);
    }

    const mediaId = await publishInstagramMediaContainer({
      connectedAccountId: connection.composio_connected_account_id,
      instagramUserId: connection.account_external_id,
      containerId,
    });
    let permalink: string | undefined;
    try {
      permalink = await getInstagramMediaPermalink({
        connectedAccountId: connection.composio_connected_account_id,
        mediaId,
      });
    } catch (permalinkError) {
      console.warn("Instagram post published but permalink lookup failed", {
        postId,
        mediaId,
        permalinkError,
      });
    }
    const publishedAt = new Date().toISOString();
    const { data: published, error: updateError } = await admin
      .from("social_posts")
      .update({
        status: "PUBLISHED",
        published_at: publishedAt,
        external_post_id: mediaId,
        external_permalink: permalink ?? null,
        failure_reason: null,
      })
      .eq("id", post.id)
      .select("*")
      .single();
    if (updateError) throw updateError;
    return published;
  } catch (publishError) {
    await admin
      .from("social_posts")
      .update({
        status: "FAILED",
        failure_reason: messageFromError(publishError),
        metadata: {
          ...currentMetadata,
          ...(containerId ? { instagramContainerId: containerId } : {}),
        },
      })
      .eq("id", post.id);
    throw publishError;
  }
}

export async function publishDueSocialPosts(limit = 10) {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("social_posts")
    .select("id")
    .eq("status", "SCHEDULED")
    .lte("scheduled_for", new Date().toISOString())
    .order("scheduled_for", { ascending: true })
    .limit(limit);
  if (error) throw error;
  const results = [];
  for (const post of data ?? []) {
    try {
      await publishSocialPost(post.id);
      results.push({ id: post.id, status: "published" });
    } catch (error) {
      results.push({
        id: post.id,
        status: "failed",
        error: messageFromError(error),
      });
    }
  }
  return results;
}
