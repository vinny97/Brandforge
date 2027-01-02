import "server-only";
import { Composio } from "@composio/core";
import { getServerEnvironment } from "@/lib/config/env";
import { ProviderConfigurationError } from "@/lib/domain/errors";
import type { SocialConnectionService } from "@/lib/domain/services";

const INSTAGRAM_TOOL_VERSION = "20260721_00";
const TIKTOK_TOOL_VERSION = "20260721_00";
const FACEBOOK_TOOL_VERSION = "20261211_01";
export const BRANDFORGE_COMPOSIO_PROJECT_ID = "pr_GW3P1rEZe5xV";
type ComposioSocialProvider =
  | "instagram"
  | "tiktok"
  | "twitter"
  | "youtube"
  | "linkedin"
  | "facebook";
type SocialConnectionVerification = Awaited<
  ReturnType<SocialConnectionService["verifyTikTokConnection"]>
>;

export type DisconnectableSocialProvider = ComposioSocialProvider;

const providerLabels: Record<ComposioSocialProvider, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  twitter: "X / Twitter",
  youtube: "YouTube",
  linkedin: "LinkedIn",
  facebook: "Facebook",
};

/**
 * A Composio entity represents one BrandForge workspace, never a person using
 * BrandForge. This prevents an Instagram connection made in one client
 * workspace from being available in another workspace owned by the same user.
 */
export function toComposioUserId(workspaceId: string) {
  return `brandforge:workspace:${workspaceId}`;
}

function createComposioClient(provider: ComposioSocialProvider) {
  const env = getServerEnvironment();
  const authConfigId = {
    instagram: env.COMPOSIO_INSTAGRAM_AUTH_CONFIG_ID,
    tiktok: env.COMPOSIO_TIKTOK_AUTH_CONFIG_ID,
    twitter: env.COMPOSIO_TWITTER_AUTH_CONFIG_ID,
    youtube: env.COMPOSIO_YOUTUBE_AUTH_CONFIG_ID,
    linkedin: env.COMPOSIO_LINKEDIN_AUTH_CONFIG_ID,
    facebook: env.COMPOSIO_FACEBOOK_AUTH_CONFIG_ID,
  }[provider];
  if (
    env.COMPOSIO_PROJECT_ID !== BRANDFORGE_COMPOSIO_PROJECT_ID ||
    !env.COMPOSIO_API_KEY ||
    !authConfigId
  ) {
    throw new ProviderConfigurationError(
      `${providerLabels[provider]} must use the Brandforge Composio project and its dedicated auth configuration.`,
    );
  }
  return {
    client: new Composio({ apiKey: env.COMPOSIO_API_KEY }),
    authConfigId,
  };
}

/** Removes Composio's stored OAuth connection so it cannot be used again. */
export async function disconnectComposioSocialAccount(input: {
  provider: DisconnectableSocialProvider;
  connectedAccountId: string;
}) {
  const { client } = createComposioClient(input.provider);
  await client.connectedAccounts.delete(input.connectedAccountId);
}

function proxyData(response: { status: number; data?: unknown }) {
  if (response.status < 200 || response.status >= 300) {
    const detail =
      typeof response.data === "object" && response.data
        ? JSON.stringify(response.data).slice(0, 500)
        : String(response.data ?? "Unknown provider error");
    throw new Error(`Instagram returned ${response.status}: ${detail}`);
  }
  return (response.data ?? {}) as Record<string, unknown>;
}

export async function createInstagramMediaContainer(input: {
  connectedAccountId: string;
  instagramUserId: string;
  imageUrl: string;
  caption: string;
}) {
  const { client } = createComposioClient("instagram");
  const response = await client.tools.proxyExecute({
    connectedAccountId: input.connectedAccountId,
    endpoint: `https://graph.facebook.com/v21.0/${encodeURIComponent(input.instagramUserId)}/media`,
    method: "POST",
    body: { image_url: input.imageUrl, caption: input.caption },
  });
  const data = proxyData(response);
  if (typeof data.id !== "string")
    throw new Error("Instagram did not return a media container identifier.");
  return data.id;
}

export async function createInstagramCarouselItem(input: {
  connectedAccountId: string;
  instagramUserId: string;
  imageUrl: string;
}) {
  const { client } = createComposioClient("instagram");
  const response = await client.tools.proxyExecute({
    connectedAccountId: input.connectedAccountId,
    endpoint: `https://graph.facebook.com/v21.0/${encodeURIComponent(input.instagramUserId)}/media`,
    method: "POST",
    body: { image_url: input.imageUrl, is_carousel_item: true },
  });
  const data = proxyData(response);
  if (typeof data.id !== "string")
    throw new Error("Instagram did not return a carousel item identifier.");
  return data.id;
}

export async function createInstagramCarouselContainer(input: {
  connectedAccountId: string;
  instagramUserId: string;
  childContainerIds: string[];
  caption: string;
}) {
  const { client } = createComposioClient("instagram");
  const response = await client.tools.proxyExecute({
    connectedAccountId: input.connectedAccountId,
    endpoint: `https://graph.facebook.com/v21.0/${encodeURIComponent(input.instagramUserId)}/media`,
    method: "POST",
    body: {
      media_type: "CAROUSEL",
      children: input.childContainerIds.join(","),
      caption: input.caption,
    },
  });
  const data = proxyData(response);
  if (typeof data.id !== "string")
    throw new Error("Instagram did not return a carousel identifier.");
  return data.id;
}

export async function createInstagramReelContainer(input: {
  connectedAccountId: string;
  instagramUserId: string;
  videoUrl: string;
  caption: string;
}) {
  const { client } = createComposioClient("instagram");
  const response = await client.tools.proxyExecute({
    connectedAccountId: input.connectedAccountId,
    endpoint: `https://graph.facebook.com/v21.0/${encodeURIComponent(input.instagramUserId)}/media`,
    method: "POST",
    body: {
      media_type: "REELS",
      video_url: input.videoUrl,
      caption: input.caption,
      share_to_feed: true,
    },
  });
  const data = proxyData(response);
  if (typeof data.id !== "string")
    throw new Error("Instagram did not return a Reel identifier.");
  return data.id;
}

export async function waitForInstagramContainer(input: {
  connectedAccountId: string;
  containerId: string;
  attempts?: number;
}) {
  const { client } = createComposioClient("instagram");
  const attempts = input.attempts ?? 12;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const response = await client.tools.proxyExecute({
      connectedAccountId: input.connectedAccountId,
      endpoint: `https://graph.facebook.com/v21.0/${encodeURIComponent(input.containerId)}`,
      method: "GET",
      parameters: [{ in: "query", name: "fields", value: "status_code" }],
    });
    const data = proxyData(response);
    if (data.status_code === "FINISHED") return;
    if (data.status_code === "ERROR" || data.status_code === "EXPIRED")
      throw new Error("Instagram could not prepare this media for publishing.");
    await new Promise((resolve) => setTimeout(resolve, 2_500));
  }
  throw new Error(
    "Instagram is still preparing this media. Try publishing again shortly.",
  );
}

export async function publishInstagramMediaContainer(input: {
  connectedAccountId: string;
  instagramUserId: string;
  containerId: string;
}) {
  const { client } = createComposioClient("instagram");
  const response = await client.tools.proxyExecute({
    connectedAccountId: input.connectedAccountId,
    endpoint: `https://graph.facebook.com/v21.0/${encodeURIComponent(input.instagramUserId)}/media_publish`,
    method: "POST",
    body: { creation_id: input.containerId },
  });
  const data = proxyData(response);
  if (typeof data.id !== "string")
    throw new Error("Instagram did not return the published post identifier.");
  return data.id;
}

export async function getInstagramMediaPermalink(input: {
  connectedAccountId: string;
  mediaId: string;
}) {
  const { client } = createComposioClient("instagram");
  const response = await client.tools.proxyExecute({
    connectedAccountId: input.connectedAccountId,
    endpoint: `https://graph.facebook.com/v21.0/${encodeURIComponent(input.mediaId)}`,
    method: "GET",
    parameters: [{ in: "query", name: "fields", value: "id,permalink" }],
  });
  const data = proxyData(response);
  return typeof data.permalink === "string" ? data.permalink : undefined;
}

/** Publishes one image post to the connected Facebook Page through Composio. */
export async function publishFacebookPhoto(input: {
  connectedAccountId: string;
  pageId: string;
  imageUrl: string;
  caption: string;
}) {
  const { client } = createComposioClient("facebook");
  const response = await client.tools.proxyExecute({
    connectedAccountId: input.connectedAccountId,
    endpoint: `https://graph.facebook.com/v21.0/${encodeURIComponent(input.pageId)}/photos`,
    method: "POST",
    body: { url: input.imageUrl, caption: input.caption },
  });
  const data = proxyData(response);
  if (typeof data.id !== "string")
    throw new Error("Facebook did not return a published post identifier.");
  return {
    id: data.id,
    permalink:
      typeof data.permalink_url === "string" ? data.permalink_url : undefined,
  };
}

function nestedRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (record.data && typeof record.data === "object")
      return nestedRecord(record.data);
    return record;
  }
  return {};
}

function requiredString(
  value: Record<string, unknown>,
  keys: string[],
  message: string,
) {
  for (const key of keys) {
    if (typeof value[key] === "string" && value[key]) return value[key];
  }
  throw new Error(message);
}

export async function publishTikTokVideo(input: {
  workspaceId: string;
  connectedAccountId: string;
  videoUrl: string;
  caption: string;
  privacyLevel:
    | "PUBLIC_TO_EVERYONE"
    | "MUTUAL_FOLLOW_FRIENDS"
    | "FOLLOWER_OF_CREATOR"
    | "SELF_ONLY";
  disableComment: boolean;
  disableDuet: boolean;
  disableStitch: boolean;
}) {
  const { client } = createComposioClient("tiktok");
  const result = await client.tools.execute("TIKTOK_PUBLISH_VIDEO", {
    userId: toComposioUserId(input.workspaceId),
    connectedAccountId: input.connectedAccountId,
    version: TIKTOK_TOOL_VERSION,
    arguments: {
      video_url: input.videoUrl,
      title: input.caption,
      privacy_level: input.privacyLevel,
      disable_comment: input.disableComment,
      disable_duet: input.disableDuet,
      disable_stitch: input.disableStitch,
    },
  });
  const data = nestedRecord(result);
  return {
    publishId: requiredString(
      data,
      ["publish_id", "publishId"],
      "TikTok did not return a publish identifier.",
    ),
    response: data,
  };
}

export async function getTikTokPublishStatus(input: {
  workspaceId: string;
  connectedAccountId: string;
  publishId: string;
}) {
  const { client } = createComposioClient("tiktok");
  const result = await client.tools.execute("TIKTOK_FETCH_PUBLISH_STATUS", {
    userId: toComposioUserId(input.workspaceId),
    connectedAccountId: input.connectedAccountId,
    version: TIKTOK_TOOL_VERSION,
    arguments: { publish_id: input.publishId },
  });
  return nestedRecord(result);
}

function mapStatus(status: string) {
  if (status === "ACTIVE") return "ACTIVE" as const;
  if (status === "FAILED") return "FAILED" as const;
  if (status === "EXPIRED" || status === "REVOKED") return "EXPIRED" as const;
  if (status === "INACTIVE") return "DISABLED" as const;
  return "PENDING" as const;
}

async function createBasicConnectionLink(
  provider: Exclude<ComposioSocialProvider, "instagram">,
  input: { workspaceId: string; callbackUrl: string },
) {
  const { client, authConfigId } = createComposioClient(provider);
  const request = await client.connectedAccounts.link(
    toComposioUserId(input.workspaceId),
    authConfigId,
    { callbackUrl: input.callbackUrl, allowMultiple: false },
  );
  if (!request.redirectUrl) {
    throw new Error(
      `Composio did not return a ${providerLabels[provider]} OAuth redirect URL.`,
    );
  }
  return { connectedAccountId: request.id, redirectUrl: request.redirectUrl };
}

async function verifyBasicConnection(
  provider: Exclude<ComposioSocialProvider, "instagram">,
  connectedAccountId: string,
): Promise<SocialConnectionVerification> {
  const { client } = createComposioClient(provider);
  const account = await client.connectedAccounts.get(connectedAccountId);
  if (account.toolkit.slug !== provider) {
    return { status: "FAILED" as const };
  }
  const status = mapStatus(account.status);
  if (status !== "ACTIVE") return { status };
  return {
    status,
    metadata: { toolkit: provider, connectionId: connectedAccountId },
  };
}

function stringFrom(value: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    if (typeof value[key] === "string" && value[key].trim())
      return value[key].trim();
  }
  return undefined;
}

function unwrapToolResult(value: unknown): unknown {
  let current = value;
  for (let depth = 0; depth < 6; depth += 1) {
    if (!current || typeof current !== "object" || Array.isArray(current))
      return current;
    const record = current as Record<string, unknown>;
    if (record.response_data !== undefined) {
      current = record.response_data;
      continue;
    }
    if (record.data !== undefined) {
      current = record.data;
      continue;
    }
    if (record.result && typeof record.result === "object") {
      current = record.result;
      continue;
    }
    return record;
  }
  return current;
}

function extractToolRecords(result: unknown): Record<string, unknown>[] {
  const payload = unwrapToolResult(result);
  if (Array.isArray(payload)) {
    return payload.filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === "object" && !Array.isArray(item),
    );
  }
  if (!payload || typeof payload !== "object") return [];
  const record = payload as Record<string, unknown>;
  for (const key of ["data", "items", "pages", "result"]) {
    const value = record[key];
    if (Array.isArray(value)) {
      return value.filter(
        (item): item is Record<string, unknown> =>
          Boolean(item) && typeof item === "object" && !Array.isArray(item),
      );
    }
  }
  return [];
}

function externalImageUrl(value: unknown) {
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol)
      ? url.toString()
      : undefined;
  } catch {
    return undefined;
  }
}

function extractProfileIdentity(result: unknown) {
  const response = nestedRecord(result);
  const data =
    response.user && typeof response.user === "object"
      ? { ...response, ...(response.user as Record<string, unknown>) }
      : response;
  const profileImageUrl = externalImageUrl(
    stringFrom(data, [
      "avatar_large_url",
      "avatar_url_100",
      "avatar_url",
      "profile_picture_url",
      "profilePictureUrl",
      "profile_image_url",
      "profileImageUrl",
    ]),
  );
  return {
    accountExternalId: stringFrom(data, ["open_id", "openId", "id"]),
    accountName: stringFrom(data, [
      "username",
      "unique_id",
      "uniqueId",
      "display_name",
      "displayName",
      "name",
    ]),
    metadata: profileImageUrl ? { profileImageUrl } : {},
  };
}

function extractInstagramIdentity(result: unknown) {
  const data = nestedRecord(result);
  const identity = extractProfileIdentity(result);
  return {
    accountExternalId: identity.accountExternalId,
    accountName: identity.accountName,
    metadata: {
      accountType:
        typeof data.account_type === "string" ? data.account_type : undefined,
      ...identity.metadata,
    },
  };
}

export class ComposioSocialConnectionService implements SocialConnectionService {
  async createInstagramConnectionLink(input: {
    workspaceId: string;
    callbackUrl: string;
  }) {
    const { client, authConfigId } = createComposioClient("instagram");
    const request = await client.connectedAccounts.link(
      toComposioUserId(input.workspaceId),
      authConfigId,
      { callbackUrl: input.callbackUrl, allowMultiple: false },
    );
    if (!request.redirectUrl) {
      throw new Error("Composio did not return an OAuth redirect URL.");
    }
    return { connectedAccountId: request.id, redirectUrl: request.redirectUrl };
  }

  async verifyInstagramConnection(input: {
    workspaceId: string;
    connectedAccountId: string;
  }) {
    const { client } = createComposioClient("instagram");
    const account = await client.connectedAccounts.get(
      input.connectedAccountId,
    );
    if (account.toolkit.slug !== "instagram") {
      return { status: "FAILED" as const };
    }
    const status = mapStatus(account.status);
    if (status !== "ACTIVE") return { status };

    const result = await client.tools.execute("INSTAGRAM_GET_USER_INFO", {
      userId: toComposioUserId(input.workspaceId),
      connectedAccountId: input.connectedAccountId,
      version: INSTAGRAM_TOOL_VERSION,
      arguments: { ig_user_id: "me", graph_api_version: "v21.0" },
    });
    return { status, ...extractInstagramIdentity(result) };
  }

  async createTikTokConnectionLink(input: {
    workspaceId: string;
    callbackUrl: string;
  }) {
    return createBasicConnectionLink("tiktok", input);
  }

  async verifyTikTokConnection(input: {
    workspaceId: string;
    connectedAccountId: string;
  }): Promise<SocialConnectionVerification> {
    const verified = await verifyBasicConnection(
      "tiktok",
      input.connectedAccountId,
    );
    if (verified.status !== "ACTIVE") return verified;

    try {
      const { client } = createComposioClient("tiktok");
      const result = await client.tools.execute("TIKTOK_GET_USER_STATS", {
        userId: toComposioUserId(input.workspaceId),
        connectedAccountId: input.connectedAccountId,
        version: TIKTOK_TOOL_VERSION,
        arguments: {
          fields:
            "open_id,display_name,username,avatar_url,avatar_url_100,avatar_large_url",
        },
      });
      const identity = extractProfileIdentity(result);
      return {
        ...verified,
        ...identity,
        metadata: {
          ...verified.metadata,
          ...identity.metadata,
        },
      };
    } catch (error) {
      // A missing optional profile scope must not invalidate a working
      // publishing connection.
      console.warn("TikTok profile identity could not be retrieved", {
        connectedAccountId: input.connectedAccountId,
        error: error instanceof Error ? error.message : String(error),
      });
      return verified;
    }
  }

  createTwitterConnectionLink(input: {
    workspaceId: string;
    callbackUrl: string;
  }) {
    return createBasicConnectionLink("twitter", input);
  }

  verifyTwitterConnection(input: {
    workspaceId: string;
    connectedAccountId: string;
  }) {
    return verifyBasicConnection("twitter", input.connectedAccountId);
  }

  createYouTubeConnectionLink(input: {
    workspaceId: string;
    callbackUrl: string;
  }) {
    return createBasicConnectionLink("youtube", input);
  }

  verifyYouTubeConnection(input: {
    workspaceId: string;
    connectedAccountId: string;
  }) {
    return verifyBasicConnection("youtube", input.connectedAccountId);
  }

  createLinkedInConnectionLink(input: {
    workspaceId: string;
    callbackUrl: string;
  }) {
    return createBasicConnectionLink("linkedin", input);
  }

  verifyLinkedInConnection(input: {
    workspaceId: string;
    connectedAccountId: string;
  }) {
    return verifyBasicConnection("linkedin", input.connectedAccountId);
  }

  createFacebookConnectionLink(input: {
    workspaceId: string;
    callbackUrl: string;
  }) {
    return createBasicConnectionLink("facebook", input);
  }

  verifyFacebookConnection(input: {
    workspaceId: string;
    connectedAccountId: string;
  }): Promise<SocialConnectionVerification> {
    return this.resolveFacebookConnection(input);
  }

  private async resolveFacebookConnection(input: {
    workspaceId: string;
    connectedAccountId: string;
  }): Promise<SocialConnectionVerification> {
    const verified = await verifyBasicConnection(
      "facebook",
      input.connectedAccountId,
    );
    if (verified.status !== "ACTIVE") return verified;

    try {
      const { client } = createComposioClient("facebook");
      const result = await client.tools.execute("FACEBOOK_GET_USER_PAGES", {
        userId: toComposioUserId(input.workspaceId),
        connectedAccountId: input.connectedAccountId,
        version: FACEBOOK_TOOL_VERSION,
        arguments: { fields: "id,name,tasks", user_id: "me" },
      });
      const pages = extractToolRecords(result)
        .map((page) => ({
          id: stringFrom(page, ["id"]),
          name: stringFrom(page, ["name"]),
        }))
        .filter((page): page is { id: string; name: string | undefined } =>
          Boolean(page.id),
        );
      const primary = pages[0];
      if (!primary?.id) {
        return {
          status: "FAILED" as const,
          metadata: {
            ...verified.metadata,
            reason: "no_facebook_page",
          },
        };
      }
      return {
        status: verified.status,
        accountExternalId: primary.id,
        accountName: primary.name ?? "Facebook Page",
        metadata: {
          ...verified.metadata,
          pages: pages.slice(0, 20).map((page) => ({
            id: page.id,
            name: page.name ?? null,
          })),
        },
      };
    } catch (error) {
      console.warn("Facebook page identity could not be retrieved", {
        connectedAccountId: input.connectedAccountId,
        error: error instanceof Error ? error.message : String(error),
      });
      return {
        status: "FAILED" as const,
        metadata: {
          ...verified.metadata,
          reason: "facebook_page_lookup_failed",
        },
      };
    }
  }
}

/** Generic Composio tool execution for Inbox reads/sends. */
export async function executeSocialTool(input: {
  provider: "instagram" | "facebook";
  workspaceId: string;
  connectedAccountId: string;
  tool: string;
  arguments: Record<string, unknown>;
  version?: string;
}) {
  const { client } = createComposioClient(input.provider);
  const version =
    input.version ??
    (input.provider === "facebook"
      ? FACEBOOK_TOOL_VERSION
      : INSTAGRAM_TOOL_VERSION);
  return client.tools.execute(input.tool, {
    userId: toComposioUserId(input.workspaceId),
    connectedAccountId: input.connectedAccountId,
    arguments: input.arguments,
    version,
  });
}

/**
 * Direct Graph API proxy through a verified Composio account. Used where the
 * Graph response shape is simpler/more complete than a toolkit wrapper.
 */
export async function proxySocialGraph(input: {
  provider: "instagram" | "facebook";
  connectedAccountId: string;
  endpoint: string;
  method: "GET" | "POST";
  parameters?: Array<{ in: "query"; name: string; value: string }>;
  body?: Record<string, unknown>;
}) {
  const { client } = createComposioClient(input.provider);
  const response = await client.tools.proxyExecute({
    connectedAccountId: input.connectedAccountId,
    endpoint: input.endpoint,
    method: input.method,
    ...(input.parameters ? { parameters: input.parameters } : {}),
    ...(input.body ? { body: input.body } : {}),
  });
  return proxyData(response);
}

/** Connected account is read only from server-managed per-brand configuration. */
export async function searchReddit(connectedAccountId:string,topic:string){
 const apiKey=getServerEnvironment().COMPOSIO_API_KEY
 if(!apiKey)throw Error("Missing Composio key")
 const client=new Composio({apiKey})
 const response=await client.tools.proxyExecute({
 connectedAccountId,method:"GET",endpoint:"https://oauth.reddit.com/search",
 parameters:Object.entries({q:topic,sort:"top",t:"month",limit:"8",include_over_18:"off"}).map(([name,value])=>({in:"query" as const,name,value}))
 })
 if(response.status!==200)throw Error("Reddit search unavailable")
 return response.data as {data:{children:{data:{title:string;subreddit:string;over_18:boolean}}[]}}
}
