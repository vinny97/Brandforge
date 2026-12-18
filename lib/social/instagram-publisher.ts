import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import {
  createInstagramCarouselContainer,
  createInstagramCarouselItem,
  createInstagramMediaContainer,
  createInstagramReelContainer,
  getInstagramMediaPermalink,
  publishFacebookPhoto,
  publishInstagramMediaContainer,
  waitForInstagramContainer,
} from "@/lib/social/composio";
import {
  getTikTokPublishStatus,
  publishTikTokPhotoCarousel,
  publishTikTokVideo,
  tiktokStatusFromProviderResponse,
} from "@/lib/social/tiktok-publisher";
import { connectionUsesZernio } from "@/lib/social/zernio";
import { relationOne } from "@/lib/supabase/relations";
import { assertInternalTestPublishingDisabled } from "@/lib/internal-testing/access";
import { recordOpportunityProjectOutcome } from "@/lib/opportunities/lifecycle";

function messageFromError(error: unknown) {
  return error instanceof Error
    ? error.message.slice(0, 900)
    : "Instagram publishing failed.";
}

type DirectMedia = {
  mediaType: "IMAGE" | "VIDEO";
  platform: "INSTAGRAM" | "TIKTOK";
  assetId: string;
};

function directMediaFromMetadata(value: unknown): DirectMedia | null {
  if (!value || typeof value !== "object") return null;
  const media = (value as { directMedia?: unknown }).directMedia;
  if (!media || typeof media !== "object") return null;
  const item = media as Record<string, unknown>;
  if (
    (item.mediaType !== "IMAGE" && item.mediaType !== "VIDEO") ||
    (item.platform !== "INSTAGRAM" && item.platform !== "TIKTOK") ||
    typeof item.assetId !== "string"
  )
    return null;
  return item as DirectMedia;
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
      "*, social_connections(id,provider,status,account_external_id,composio_connected_account_id,metadata), creative_projects(creative_type,platform,title), creative_versions(id,final_asset_id,output_asset_ids,assets!creative_versions_final_asset_id_fkey(storage_path,mime_type))",
    )
    .eq("id", postId)
    .single();
  if (error || !post) throw error ?? new Error("Post not found.");
  await assertInternalTestPublishingDisabled(post.workspace_id);
  if (post.status === "PUBLISHED") return post;
  if (!["APPROVED", "SCHEDULED", "FAILED", "PUBLISHING"].includes(post.status))
    throw new Error("Approve this post before publishing it.");
  const currentMetadata =
    post.metadata && typeof post.metadata === "object"
      ? (post.metadata as Record<string, unknown>)
      : {};
  const directMedia = directMediaFromMetadata(currentMetadata);

  const version = relationOne(post.creative_versions);
  const project = relationOne(post.creative_projects);
  const preferredProvider =
    project?.creative_type === "TIKTOK_SLIDESHOW" ||
    project?.platform === "TIKTOK" ||
    directMedia?.platform === "TIKTOK"
      ? "TIKTOK"
      : null;

  let connection = relationOne(post.social_connections);
  if (
    connection &&
    !["INSTAGRAM", "FACEBOOK", "TIKTOK"].includes(connection.provider)
  )
    throw new Error(
      "Automatic publishing is not available for this platform yet.",
    );
  if (
    !connection ||
    (preferredProvider && connection.provider !== preferredProvider)
  ) {
    const { data } = await admin
      .from("social_connections")
      .select(
        "id,status,account_external_id,composio_connected_account_id,metadata,provider",
      )
      .eq("workspace_id", post.workspace_id)
      .eq(
        "provider",
        preferredProvider ?? directMedia?.platform ?? "INSTAGRAM",
      )
      .eq("status", "ACTIVE")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    connection = data;
  }
  if (
    !connection ||
    connection.status !== "ACTIVE" ||
    !connection.composio_connected_account_id ||
    // Instagram/Facebook still require external page/user ids; TikTok via
    // Zernio stores the account id on composio_connected_account_id.
    (connection.provider !== "TIKTOK" && !connection.account_external_id)
  )
    throw new Error(
      "Connect and verify the selected social account before publishing.",
    );

  const asset = relationOne(version?.assets);
  if (!asset?.storage_path && project?.creative_type !== "TIKTOK_SLIDESHOW")
    throw new Error("This post has no publishable media.");

  if (connection.provider === "TIKTOK") {
    const existingPublishId = currentMetadata.tiktokPublishId;
    if (post.status === "PUBLISHING" && typeof existingPublishId === "string") {
      const response = await getTikTokPublishStatus({
        workspaceId: post.workspace_id,
        connectedAccountId: connection.composio_connected_account_id,
        publishId: existingPublishId,
        connectionMetadata: connection.metadata,
      });
      const status = tiktokStatusFromProviderResponse(response);
      const { data, error: updateError } = await admin
        .from("social_posts")
        .update({
          status,
          published_at: status === "PUBLISHED" ? new Date().toISOString() : null,
          external_permalink:
            status === "PUBLISHED" &&
            typeof (response as { platformPostUrl?: unknown }).platformPostUrl ===
              "string"
              ? String(
                  (response as { platformPostUrl?: string }).platformPostUrl,
                )
              : post.external_permalink,
          failure_reason:
            status === "FAILED"
              ? "TikTok did not complete this publishing request."
              : null,
          metadata: { ...currentMetadata, tiktokPublishResponse: response },
        })
        .eq("id", post.id)
        .select("*")
        .single();
      if (updateError) throw updateError;
      return data;
    }

    const caption = [post.caption, ...(post.hashtags ?? [])]
      .filter(Boolean)
      .join("\n\n");
    const isPhotoSlideshow =
      project?.creative_type === "TIKTOK_SLIDESHOW" ||
      project?.creative_type === "CAROUSEL" ||
      (project?.platform === "TIKTOK" &&
        project?.creative_type !== "SHORT_REEL" &&
        directMedia?.mediaType !== "VIDEO" &&
        !directMedia);

    const { error: startError } = await admin
      .from("social_posts")
      .update({
        status: "PUBLISHING",
        scheduled_for: post.scheduled_for ?? new Date().toISOString(),
        connection_id: connection.id,
        publish_attempts: post.publish_attempts + 1,
        failure_reason: null,
      })
      .eq("id", post.id);
    if (startError) throw startError;

    try {
      let published: Awaited<ReturnType<typeof publishTikTokVideo>>;
      if (isPhotoSlideshow) {
        if (!connectionUsesZernio(connection.metadata))
          throw new Error(
            "TikTok slideshow publishing requires a Zernio-connected TikTok account.",
          );
        const outputAssetIds = Array.isArray(version?.output_asset_ids)
          ? version.output_asset_ids.filter(
              (id: unknown): id is string => typeof id === "string",
            )
          : [];
        const assetIds =
          outputAssetIds.length > 0
            ? outputAssetIds
            : asset?.storage_path
              ? [version?.final_asset_id].filter(
                  (id: unknown): id is string => typeof id === "string",
                )
              : [];
        if (assetIds.length < 1)
          throw new Error(
            "This TikTok slideshow does not have finished slide images yet.",
          );
        const { data: slideAssets, error: slideAssetsError } = await admin
          .from("assets")
          .select("id,storage_path")
          .in("id", assetIds)
          .eq("workspace_id", post.workspace_id);
        if (slideAssetsError) throw slideAssetsError;
        const paths = new Map(
          (slideAssets ?? []).map((item) => [item.id, item.storage_path]),
        );
        const imageUrls: string[] = [];
        for (const assetId of assetIds) {
          const path = paths.get(assetId);
          if (!path)
            throw new Error("A TikTok slideshow slide image is unavailable.");
          imageUrls.push(
            await new SupabaseAssetStorage().createSignedUrl({
              path,
              expiresIn: 60 * 60,
            }),
          );
        }
        const title =
          (typeof project?.title === "string" && project.title.trim()) ||
          caption.split("\n")[0] ||
          "New post";
        published = await publishTikTokPhotoCarousel({
          connectedAccountId: connection.composio_connected_account_id,
          imageUrls,
          title,
          caption,
          privacyLevel: "PUBLIC_TO_EVERYONE",
          connectionMetadata: connection.metadata,
        });
      } else {
        if (!directMedia || directMedia.mediaType !== "VIDEO") {
          if (!asset?.storage_path)
            throw new Error("TikTok video publishing requires a finished video.");
          // Fall through with final asset as video when direct media is absent.
        }
        if (!asset?.storage_path)
          throw new Error("TikTok video publishing requires a finished video.");
        const videoUrl = await new SupabaseAssetStorage().createSignedUrl({
          path: asset.storage_path,
          expiresIn: 60 * 60,
        });
        published = await publishTikTokVideo({
          workspaceId: post.workspace_id,
          connectedAccountId: connection.composio_connected_account_id,
          videoUrl,
          caption,
          privacyLevel: "PUBLIC_TO_EVERYONE",
          disableComment: false,
          disableDuet: false,
          disableStitch: false,
          connectionMetadata: connection.metadata,
        });
      }

      const { data, error: updateError } = await admin
        .from("social_posts")
        .update({
          external_post_id: published.publishId,
          external_permalink: published.platformPostUrl ?? null,
          metadata: {
            ...currentMetadata,
            tiktokPublishId: published.publishId,
            tiktokPublishResponse: published.response,
            tiktokProvider: published.provider,
            tiktokMediaKind: published.mediaKind,
          },
        })
        .eq("id", post.id)
        .select("*")
        .single();
      if (updateError) throw updateError;
      return data;
    } catch (publishError) {
      await admin
        .from("social_posts")
        .update({
          status: "FAILED",
          failure_reason: messageFromError(publishError),
        })
        .eq("id", post.id);
      throw publishError;
    }
  }

  if (connection.provider === "FACEBOOK") {
    if (project?.creative_type !== "IMAGE_POST")
      throw new Error(
        "Carousel and Reel publishing is currently available for Instagram only.",
      );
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
      const imageUrl = await new SupabaseAssetStorage().createSignedUrl({
        path: asset.storage_path,
        expiresIn: 60 * 60,
      });
      const published = await publishFacebookPhoto({
        connectedAccountId: connection.composio_connected_account_id,
        pageId: connection.account_external_id,
        imageUrl,
        caption: [post.caption, ...(post.hashtags ?? [])]
          .filter(Boolean)
          .join("\n\n"),
      });
      const { data, error: updateError } = await admin
        .from("social_posts")
        .update({
          status: "PUBLISHED",
          published_at: new Date().toISOString(),
          external_post_id: published.id,
          external_permalink: published.permalink ?? null,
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
        metadata: { post_id: post.id, provider: "FACEBOOK" },
      });
      return data;
    } catch (publishError) {
      await admin
        .from("social_posts")
        .update({
          status: "FAILED",
          failure_reason: messageFromError(publishError),
        })
        .eq("id", post.id);
      throw publishError;
    }
  }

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
      const caption = [post.caption, ...(post.hashtags ?? [])]
        .filter(Boolean)
        .join("\n\n");
      if (project?.creative_type === "CAROUSEL") {
        const outputAssetIds = Array.isArray(version?.output_asset_ids)
          ? version.output_asset_ids.filter(
              (id: unknown): id is string => typeof id === "string",
            )
          : [];
        if (outputAssetIds.length < 3)
          throw new Error(
            "This carousel does not have enough finished slides.",
          );
        const { data: slideAssets, error: slideAssetsError } = await admin
          .from("assets")
          .select("id,storage_path")
          .in("id", outputAssetIds)
          .eq("workspace_id", post.workspace_id);
        if (slideAssetsError) throw slideAssetsError;
        const paths = new Map(
          (slideAssets ?? []).map((item) => [item.id, item.storage_path]),
        );
        const childContainerIds: string[] = [];
        for (const assetId of outputAssetIds) {
          const path = paths.get(assetId);
          if (!path) throw new Error("A carousel slide is unavailable.");
          const imageUrl = await new SupabaseAssetStorage().createSignedUrl({
            path,
            expiresIn: 60 * 60,
          });
          const childId = await createInstagramCarouselItem({
            connectedAccountId: connection.composio_connected_account_id,
            instagramUserId: connection.account_external_id,
            imageUrl,
          });
          await waitForInstagramContainer({
            connectedAccountId: connection.composio_connected_account_id,
            containerId: childId,
          });
          childContainerIds.push(childId);
        }
        containerId = await createInstagramCarouselContainer({
          connectedAccountId: connection.composio_connected_account_id,
          instagramUserId: connection.account_external_id,
          childContainerIds,
          caption,
        });
      } else if (directMedia?.mediaType === "VIDEO") {
        const videoUrl = await new SupabaseAssetStorage().createSignedUrl({
          path: asset.storage_path,
          expiresIn: 60 * 60,
        });
        containerId = await createInstagramReelContainer({
          connectedAccountId: connection.composio_connected_account_id,
          instagramUserId: connection.account_external_id,
          videoUrl,
          caption,
        });
      } else if (project?.creative_type === "SHORT_REEL") {
        let videoStoragePath =
          asset?.storage_path &&
          (asset.mime_type?.startsWith("video/") ||
            asset.storage_path.endsWith(".mp4"))
            ? asset.storage_path
            : null;
        if (!videoStoragePath) {
          const { data: videoJob, error: videoJobError } = await admin
            .from("ai_video_jobs")
            .select(
              "status,assets!ai_video_jobs_output_asset_id_fkey(storage_path)",
            )
            .eq("project_id", post.project_id)
            .eq("product_type", "REEL")
            .eq("status", "SUCCEEDED")
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          if (videoJobError) throw videoJobError;
          const videoAsset = Array.isArray(videoJob?.assets)
            ? videoJob.assets[0]
            : videoJob?.assets;
          videoStoragePath = videoAsset?.storage_path ?? null;
        }
        if (!videoStoragePath)
          throw new Error("This Reel does not have a finished video.");
        const videoUrl = await new SupabaseAssetStorage().createSignedUrl({
          path: videoStoragePath,
          expiresIn: 60 * 60,
        });
        containerId = await createInstagramReelContainer({
          connectedAccountId: connection.composio_connected_account_id,
          instagramUserId: connection.account_external_id,
          videoUrl,
          caption,
        });
      } else {
        const imageUrl = await new SupabaseAssetStorage().createSignedUrl({
          path: asset.storage_path,
          expiresIn: 60 * 60,
        });
        containerId = await createInstagramMediaContainer({
          connectedAccountId: connection.composio_connected_account_id,
          instagramUserId: connection.account_external_id,
          imageUrl,
          caption,
        });
      }
      if (project?.creative_type !== "IMAGE_POST")
        await waitForInstagramContainer({
          connectedAccountId: connection.composio_connected_account_id,
          containerId,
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
  const { data: scheduled, error } = await admin
    .from("social_posts")
    .select(
      "id,metadata,campaign_id,campaign_channel_id,social_connections(provider),campaigns(status),campaign_channels(status)",
    )
    .eq("status", "SCHEDULED")
    .lte("scheduled_for", new Date().toISOString())
    .order("scheduled_for", { ascending: true })
    .limit(limit);
  if (error) throw error;
  const { data: processing, error: processingError } = await admin
    .from("social_posts")
    .select(
      "id,metadata,campaign_id,campaign_channel_id,social_connections(provider),campaigns(status),campaign_channels(status)",
    )
    .eq("status", "PUBLISHING")
    .order("updated_at", { ascending: true })
    .limit(limit);
  if (processingError) throw processingError;
  const results = [];
  const posts = [
    ...(scheduled ?? []),
    ...(processing ?? []).filter((post) => {
      const metadata =
        post.metadata && typeof post.metadata === "object"
          ? (post.metadata as Record<string, unknown>)
          : {};
      return directMediaFromMetadata(metadata)?.platform === "TIKTOK";
    }),
  ].slice(0, limit);
  for (const post of posts) {
    const metadata = (post.metadata ?? {}) as Record<string, unknown>;
    const connection = relationOne(post.social_connections) as {
      provider?: string;
    } | null;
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
    const directMedia = directMediaFromMetadata(metadata);
    if (
      connection?.provider &&
      !["INSTAGRAM", "FACEBOOK"].includes(connection.provider) &&
      !(connection.provider === "TIKTOK" && directMedia?.mediaType === "VIDEO")
    ) {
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
