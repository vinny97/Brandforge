import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import {
  createInstagramMediaContainer,
  getInstagramMediaPermalink,
  publishFacebookPhoto,
  publishInstagramMediaContainer,
} from "@/lib/social/composio";
import { relationOne } from "@/lib/supabase/relations";
import { assertInternalTestPublishingDisabled } from "@/lib/internal-testing/access";
import { recordOpportunityProjectOutcome } from "@/lib/opportunities/lifecycle";

function messageFromError(error: unknown) {
  return error instanceof Error
    ? error.message.slice(0, 900)
    : "Instagram publishing failed.";
}

async function recordAutopilotPostActivity(
  workspaceId: string,
  metadata: Record<string, unknown>,
  eventType: string,
  message: string,
) {
  const planId = metadata.autopilotPlanId;
  if (typeof planId !== "string") return;
  await createSupabaseAdminClient().from("autopilot_activity_events").insert({
    plan_id: planId,
    workspace_id: workspaceId,
    event_type: eventType,
    message,
    metadata,
  });
}

export async function publishSocialPost(postId: string) {
  const admin = createSupabaseAdminClient();
  const { data: post, error } = await admin
    .from("social_posts")
    .select(
      "*, social_connections(id,provider,status,account_external_id,composio_connected_account_id), creative_versions(id,final_asset_id,assets!creative_versions_final_asset_id_fkey(storage_path))",
    )
    .eq("id", postId)
    .single();
  if (error || !post) throw error ?? new Error("Post not found.");
  await assertInternalTestPublishingDisabled(post.workspace_id);
  if (post.status === "PUBLISHED") return post;
  if (!["APPROVED", "SCHEDULED", "FAILED", "PUBLISHING"].includes(post.status))
    throw new Error("Approve this post before publishing it.");

  let connection = relationOne(post.social_connections);
  if (connection && !["INSTAGRAM", "FACEBOOK"].includes(connection.provider))
    throw new Error("Automatic publishing is not available for this platform yet.");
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
    throw new Error("Connect and verify the selected social account before publishing.");

  const version = relationOne(post.creative_versions);
  const asset = relationOne(version?.assets);
  if (!asset?.storage_path)
    throw new Error("This post has no publishable image.");

  if (connection.provider === "FACEBOOK") {
    await admin.from("social_posts").update({ status: "PUBLISHING", scheduled_for: post.scheduled_for ?? new Date().toISOString(), connection_id: connection.id, publish_attempts: post.publish_attempts + 1, failure_reason: null }).eq("id", post.id);
    try {
      const imageUrl = await new SupabaseAssetStorage().createSignedUrl({ path: asset.storage_path, expiresIn: 60 * 60 });
      const published = await publishFacebookPhoto({ connectedAccountId: connection.composio_connected_account_id, pageId: connection.account_external_id, imageUrl, caption: [post.caption, ...(post.hashtags ?? [])].filter(Boolean).join("\n\n") });
      const { data, error: updateError } = await admin.from("social_posts").update({ status: "PUBLISHED", published_at: new Date().toISOString(), external_post_id: published.id, external_permalink: published.permalink ?? null, failure_reason: null }).eq("id", post.id).select("*").single();
      if (updateError) throw updateError;
      await recordOpportunityProjectOutcome({
        database: admin,
        projectId: post.project_id,
        eventType: "OPPORTUNITY_PUBLISHED",
        status: "PUBLISHED",
        metadata: { post_id: post.id, provider: "FACEBOOK" },
      });
      return data;
    } catch (publishError) {
      await admin.from("social_posts").update({ status: "FAILED", failure_reason: messageFromError(publishError) }).eq("id", post.id);
      throw publishError;
    }
  }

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
    await recordOpportunityProjectOutcome({
      database: admin,
      projectId: post.project_id,
      eventType: "OPPORTUNITY_PUBLISHED",
      status: "PUBLISHED",
      metadata: { post_id: post.id, provider: "INSTAGRAM" },
    });
    await recordAutopilotPostActivity(
      post.workspace_id,
      currentMetadata,
      "PUBLISHED",
      "Published an Instagram post.",
    );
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
    await recordAutopilotPostActivity(
      post.workspace_id,
      currentMetadata,
      "PUBLISH_FAILED",
      "An Instagram post needs attention before it can publish.",
    );
    throw publishError;
  }
}

export async function publishDueSocialPosts(limit = 10) {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("social_posts")
    .select(
      "id,metadata,campaign_id,campaign_channel_id,social_connections(provider),campaigns(status),campaign_channels(status)",
    )
    .eq("status", "SCHEDULED")
    .lte("scheduled_for", new Date().toISOString())
    .order("scheduled_for", { ascending: true })
    .limit(limit);
  if (error) throw error;
  const results = [];
  for (const post of data ?? []) {
    const metadata = (post.metadata ?? {}) as Record<string, unknown>;
    const connection = relationOne(post.social_connections) as
      | { provider?: string }
      | null;
    const campaign = relationOne(post.campaigns) as { status?: string } | null;
    const channel = relationOne(post.campaign_channels) as {
      status?: string;
    } | null;
    if (
      post.campaign_id &&
      (campaign?.status !== "ACTIVE" || channel?.status !== "ACTIVE")
    ) {
      results.push({ id: post.id, status: "paused" });
      continue;
    }
    if (connection?.provider && !["INSTAGRAM", "FACEBOOK"].includes(connection.provider)) {
      results.push({ id: post.id, status: "awaiting_platform_publisher" });
      continue;
    }
    if (typeof metadata.autopilotPlanId === "string") {
      const { data: plan } = await admin
        .from("autopilot_plans")
        .select("state")
        .eq("id", metadata.autopilotPlanId)
        .maybeSingle();
      if (plan?.state !== "ACTIVE") {
        results.push({ id: post.id, status: "paused" });
        continue;
      }
    }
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
