import "server-only";

import { getServerEnvironment } from "@/lib/config/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const ZERNIO_BASE_URL = "https://zernio.com/api/v1";

export type ZernioAccount = {
  _id: string;
  platform?: string;
  username?: string;
  displayName?: string;
  name?: string;
  profileId?: string;
  avatarUrl?: string;
  status?: string;
};

export type ZernioTikTokPrivacyLevel =
  | "PUBLIC_TO_EVERYONE"
  | "MUTUAL_FOLLOW_FRIENDS"
  | "FOLLOWER_OF_CREATOR"
  | "SELF_ONLY";

export function isZernioTikTokEnabled() {
  return Boolean(getServerEnvironment().ZERNIO_API_KEY?.trim());
}

function zernioHeaders() {
  const key = getServerEnvironment().ZERNIO_API_KEY?.trim();
  if (!key)
    throw new Error(
      "Zernio is not configured. Add ZERNIO_API_KEY to enable TikTok connections.",
    );
  return {
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
}

async function zernioFetch<T>(
  path: string,
  init?: RequestInit & { query?: Record<string, string | undefined> },
): Promise<T> {
  const url = new URL(`${ZERNIO_BASE_URL}${path}`);
  for (const [key, value] of Object.entries(init?.query ?? {})) {
    if (value) url.searchParams.set(key, value);
  }
  const response = await fetch(url, {
    ...init,
    headers: {
      ...zernioHeaders(),
      ...(init?.headers ?? {}),
    },
    signal: init?.signal ?? AbortSignal.timeout(60_000),
  });
  const payload = (await response.json().catch(() => null)) as T | null;
  if (!response.ok) {
    const detail =
      payload && typeof payload === "object"
        ? JSON.stringify(payload).slice(0, 500)
        : response.statusText;
    throw new Error(`Zernio request failed (${response.status}): ${detail}`);
  }
  return payload as T;
}

function profileNameForWorkspace(workspaceId: string) {
  // Profile names must be unique within the Zernio team.
  return `brandforge_${workspaceId.replaceAll("-", "")}`;
}

export async function ensureZernioProfileForWorkspace(input: {
  workspaceId: string;
  brandLabel?: string | null;
}) {
  const database = createSupabaseAdminClient();
  const { data: settings, error } = await database
    .from("workspace_settings")
    .select("workspace_id,zernio_profile_id")
    .eq("workspace_id", input.workspaceId)
    .maybeSingle();
  if (error) throw error;
  if (settings?.zernio_profile_id) return settings.zernio_profile_id as string;

  const name = profileNameForWorkspace(input.workspaceId);
  let profileId: string | undefined;
  try {
    const created = await zernioFetch<{
      profile?: { _id?: string };
      data?: { profile?: { _id?: string } };
    }>("/profiles", {
      method: "POST",
      body: JSON.stringify({
        name,
        description: input.brandLabel
          ? `BrandForge workspace · ${input.brandLabel}`
          : `BrandForge workspace ${input.workspaceId}`,
      }),
    });
    profileId =
      created.profile?._id ??
      created.data?.profile?._id ??
      (created as { _id?: string })._id;
  } catch (createError) {
    // Profile may already exist if a previous write failed mid-flight.
    const listed = await zernioFetch<{
      profiles?: Array<{ _id?: string; name?: string }>;
      data?: { profiles?: Array<{ _id?: string; name?: string }> };
    }>("/profiles");
    const profiles = listed.profiles ?? listed.data?.profiles ?? [];
    profileId = profiles.find((profile) => profile.name === name)?._id;
    if (!profileId) throw createError;
  }
  if (!profileId) throw new Error("Zernio did not return a profile id.");

  const { error: upsertError } = await database.from("workspace_settings").upsert(
    {
      workspace_id: input.workspaceId,
      zernio_profile_id: profileId,
    },
    { onConflict: "workspace_id" },
  );
  if (upsertError) throw upsertError;
  return profileId;
}

export async function createZernioTikTokConnectUrl(input: {
  profileId: string;
  redirectUrl: string;
}) {
  const result = await zernioFetch<{
    authUrl?: string;
    data?: { authUrl?: string };
    state?: string;
  }>(`/connect/tiktok`, {
    method: "GET",
    query: {
      profileId: input.profileId,
      redirect_url: input.redirectUrl,
    },
  });
  const authUrl = result.authUrl ?? result.data?.authUrl;
  if (!authUrl) throw new Error("Zernio did not return a TikTok OAuth URL.");
  return { authUrl, state: result.state };
}

export async function listZernioAccounts(profileId: string) {
  const result = await zernioFetch<{
    accounts?: ZernioAccount[];
    data?: { accounts?: ZernioAccount[] };
  }>("/accounts", {
    method: "GET",
    query: { profileId },
  });
  return result.accounts ?? result.data?.accounts ?? [];
}

export async function findZernioTikTokAccount(profileId: string) {
  const accounts = await listZernioAccounts(profileId);
  const tiktokAccounts = accounts.filter(
    (account) => (account.platform ?? "").toLowerCase() === "tiktok",
  );
  return tiktokAccounts[tiktokAccounts.length - 1] ?? null;
}

export async function deleteZernioAccount(accountId: string) {
  await zernioFetch(`/accounts/${encodeURIComponent(accountId)}`, {
    method: "DELETE",
  });
}

export async function getZernioTikTokCreatorInfo(input: {
  accountId: string;
  mediaType?: "video" | "photo";
}) {
  return zernioFetch<Record<string, unknown>>(
    `/accounts/${encodeURIComponent(input.accountId)}/tiktok/creator-info`,
    {
      method: "GET",
      query: { mediaType: input.mediaType ?? "video" },
    },
  );
}

export async function publishZernioTikTokPhotoCarousel(input: {
  accountId: string;
  imageUrls: string[];
  title: string;
  description: string;
  privacyLevel: ZernioTikTokPrivacyLevel;
  allowComment?: boolean;
  publishNow?: boolean;
}) {
  if (input.imageUrls.length < 1)
    throw new Error("TikTok photo posts need at least one image URL.");
  const body = {
    content: input.title.slice(0, 90),
    mediaItems: input.imageUrls.slice(0, 35).map((url) => ({
      type: "image" as const,
      url,
    })),
    platforms: [{ platform: "tiktok", accountId: input.accountId }],
    tiktokSettings: {
      privacy_level: input.privacyLevel,
      allow_comment: input.allowComment ?? true,
      media_type: "photo",
      photo_cover_index: 0,
      description: input.description.slice(0, 4000),
      auto_add_music: true,
      content_preview_confirmed: true,
      express_consent_given: true,
    },
    ...(input.publishNow === false ? {} : { publishNow: true }),
  };
  const result = await zernioFetch<{
    post?: { _id?: string; status?: string; platformPostUrl?: string };
    data?: {
      post?: { _id?: string; status?: string; platformPostUrl?: string };
    };
  }>("/posts", {
    method: "POST",
    body: JSON.stringify(body),
  });
  const post = result.post ?? result.data?.post;
  if (!post?._id)
    throw new Error("Zernio did not return a TikTok photo post id.");
  return {
    publishId: post._id,
    status: post.status,
    platformPostUrl: post.platformPostUrl,
    response: result as Record<string, unknown>,
  };
}

export async function publishZernioTikTokVideo(input: {
  accountId: string;
  videoUrl: string;
  caption: string;
  privacyLevel: ZernioTikTokPrivacyLevel;
  allowComment: boolean;
  allowDuet: boolean;
  allowStitch: boolean;
  publishNow?: boolean;
}) {
  const body = {
    content: input.caption.slice(0, 2200),
    mediaItems: [{ type: "video", url: input.videoUrl }],
    platforms: [{ platform: "tiktok", accountId: input.accountId }],
    tiktokSettings: {
      privacy_level: input.privacyLevel,
      allow_comment: input.allowComment,
      allow_duet: input.allowDuet,
      allow_stitch: input.allowStitch,
      content_preview_confirmed: true,
      express_consent_given: true,
    },
    ...(input.publishNow === false
      ? {}
      : { publishNow: true }),
  };
  const result = await zernioFetch<{
    post?: { _id?: string; status?: string; platformPostUrl?: string };
    data?: {
      post?: { _id?: string; status?: string; platformPostUrl?: string };
    };
  }>("/posts", {
    method: "POST",
    body: JSON.stringify(body),
  });
  const post = result.post ?? result.data?.post;
  if (!post?._id) throw new Error("Zernio did not return a TikTok post id.");
  return {
    publishId: post._id,
    status: post.status,
    platformPostUrl: post.platformPostUrl,
    response: result as Record<string, unknown>,
  };
}

export async function getZernioPost(postId: string) {
  const result = await zernioFetch<{
    post?: Record<string, unknown>;
    data?: { post?: Record<string, unknown> };
  }>(`/posts/${encodeURIComponent(postId)}`, { method: "GET" });
  return result.post ?? result.data?.post ?? (result as Record<string, unknown>);
}

export function connectionUsesZernio(metadata: unknown) {
  if (!metadata || typeof metadata !== "object") return false;
  return (metadata as Record<string, unknown>).integration === "zernio";
}

export function zernioProfileIdFromMetadata(metadata: unknown) {
  if (!metadata || typeof metadata !== "object") return undefined;
  const value = (metadata as Record<string, unknown>).zernioProfileId;
  return typeof value === "string" && value ? value : undefined;
}
