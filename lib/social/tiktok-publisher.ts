import "server-only";

import {
  getTikTokPublishStatus as getComposioTikTokPublishStatus,
  publishTikTokVideo as publishComposioTikTokVideo,
} from "@/lib/social/composio";
import {
  connectionUsesZernio,
  getZernioPost,
  publishZernioTikTokPhotoCarousel,
  publishZernioTikTokVideo,
  type ZernioTikTokPrivacyLevel,
} from "@/lib/social/zernio";

export type TikTokPrivacyLevel = ZernioTikTokPrivacyLevel;

export type TikTokPublishResult = {
  publishId: string;
  response: Record<string, unknown>;
  platformPostUrl?: string;
  provider: "zernio" | "composio";
  mediaKind: "video" | "photo_carousel";
};

/**
 * Publishes a TikTok video through Zernio when the connection was made via
 * Zernio; otherwise falls back to the legacy Composio path.
 */
export async function publishTikTokVideo(input: {
  workspaceId: string;
  connectedAccountId: string;
  videoUrl: string;
  caption: string;
  privacyLevel: TikTokPrivacyLevel;
  disableComment: boolean;
  disableDuet: boolean;
  disableStitch: boolean;
  connectionMetadata?: unknown;
}): Promise<TikTokPublishResult> {
  if (connectionUsesZernio(input.connectionMetadata)) {
    const published = await publishZernioTikTokVideo({
      accountId: input.connectedAccountId,
      videoUrl: input.videoUrl,
      caption: input.caption,
      privacyLevel: input.privacyLevel,
      allowComment: !input.disableComment,
      allowDuet: !input.disableDuet,
      allowStitch: !input.disableStitch,
      publishNow: true,
    });
    return {
      publishId: published.publishId,
      response: published.response,
      platformPostUrl: published.platformPostUrl,
      provider: "zernio",
      mediaKind: "video",
    };
  }

  const published = await publishComposioTikTokVideo({
    workspaceId: input.workspaceId,
    connectedAccountId: input.connectedAccountId,
    videoUrl: input.videoUrl,
    caption: input.caption,
    privacyLevel: input.privacyLevel,
    disableComment: input.disableComment,
    disableDuet: input.disableDuet,
    disableStitch: input.disableStitch,
  });
  return {
    ...published,
    provider: "composio",
    mediaKind: "video",
  };
}

/**
 * Publishes a TikTok photo carousel / native photo slideshow via Zernio.
 * Composio does not support this path in BrandForge V1.
 */
export async function publishTikTokPhotoCarousel(input: {
  connectedAccountId: string;
  imageUrls: string[];
  title: string;
  caption: string;
  privacyLevel?: TikTokPrivacyLevel;
  disableComment?: boolean;
  connectionMetadata?: unknown;
}): Promise<TikTokPublishResult> {
  if (!connectionUsesZernio(input.connectionMetadata))
    throw new Error(
      "TikTok photo carousels require a Zernio-connected TikTok account. Disconnect and reconnect TikTok after Zernio is enabled.",
    );
  if (input.imageUrls.length < 1)
    throw new Error("Add at least one finished slide image before publishing.");

  const published = await publishZernioTikTokPhotoCarousel({
    accountId: input.connectedAccountId,
    imageUrls: input.imageUrls,
    title: input.title.slice(0, 90),
    description: input.caption.slice(0, 4000),
    privacyLevel: input.privacyLevel ?? "PUBLIC_TO_EVERYONE",
    allowComment: !(input.disableComment ?? false),
    publishNow: true,
  });
  return {
    publishId: published.publishId,
    response: published.response,
    platformPostUrl: published.platformPostUrl,
    provider: "zernio",
    mediaKind: "photo_carousel",
  };
}

export async function getTikTokPublishStatus(input: {
  workspaceId: string;
  connectedAccountId: string;
  publishId: string;
  connectionMetadata?: unknown;
}) {
  if (connectionUsesZernio(input.connectionMetadata)) {
    const post = await getZernioPost(input.publishId);
    return {
      ...post,
      provider: "zernio",
    };
  }
  return getComposioTikTokPublishStatus({
    workspaceId: input.workspaceId,
    connectedAccountId: input.connectedAccountId,
    publishId: input.publishId,
  });
}

export function tiktokStatusFromProviderResponse(response: unknown) {
  const encoded = JSON.stringify(response ?? {}).toUpperCase();
  if (
    encoded.includes("PUBLISH_COMPLETE") ||
    encoded.includes('"STATUS":"PUBLISHED"') ||
    encoded.includes('"STATUS":"PUBLISHED"') ||
    /"STATUS"\s*:\s*"PUBLISHED"/.test(encoded) ||
    encoded.includes('"PUBLISHED"')
  )
    return "PUBLISHED" as const;
  if (
    encoded.includes("FAIL") ||
    encoded.includes("REJECT") ||
    encoded.includes('"STATUS":"FAILED"')
  )
    return "FAILED" as const;
  if (encoded.includes("SCHEDULED") || encoded.includes("PUBLISHING"))
    return "PUBLISHING" as const;
  return "PUBLISHING" as const;
}
