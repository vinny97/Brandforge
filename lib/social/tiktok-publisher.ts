import "server-only";

import {
  getTikTokPublishStatus as getComposioTikTokPublishStatus,
  publishTikTokVideo as publishComposioTikTokVideo,
} from "@/lib/social/composio";
import {
  connectionUsesZernio,
  getZernioPost,
  publishZernioTikTokVideo,
  type ZernioTikTokPrivacyLevel,
} from "@/lib/social/zernio";

export type TikTokPrivacyLevel = ZernioTikTokPrivacyLevel;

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
}) {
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
      provider: "zernio" as const,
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
    provider: "composio" as const,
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
