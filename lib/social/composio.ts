import "server-only";
import { Composio } from "@composio/core";
import { getServerEnvironment } from "@/lib/config/env";
import { ProviderConfigurationError } from "@/lib/domain/errors";
import type { SocialConnectionService } from "@/lib/domain/services";

const INSTAGRAM_TOOL_VERSION = "20260721_00";
export const BRANDFORGE_COMPOSIO_PROJECT_ID = "pr_GW3P1rEZe5xV";

/**
 * A Composio entity represents one BrandForge workspace, never a person using
 * BrandForge. This prevents an Instagram connection made in one client
 * workspace from being available in another workspace owned by the same user.
 */
export function toComposioUserId(workspaceId: string) {
  return `brandforge:workspace:${workspaceId}`;
}

function createComposioClient(provider: "instagram" | "tiktok") {
  const env = getServerEnvironment();
  const authConfigId =
    provider === "instagram"
      ? env.COMPOSIO_INSTAGRAM_AUTH_CONFIG_ID
      : env.COMPOSIO_TIKTOK_AUTH_CONFIG_ID;
  if (
    env.COMPOSIO_PROJECT_ID !== BRANDFORGE_COMPOSIO_PROJECT_ID ||
    !env.COMPOSIO_API_KEY ||
    !authConfigId
  ) {
    throw new ProviderConfigurationError(
      `${provider === "instagram" ? "Instagram" : "TikTok"} must use the Brandforge Composio project and its dedicated auth configuration.`,
    );
  }
  return {
    client: new Composio({ apiKey: env.COMPOSIO_API_KEY }),
    authConfigId,
  };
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

function mapStatus(status: string) {
  if (status === "ACTIVE") return "ACTIVE" as const;
  if (status === "FAILED") return "FAILED" as const;
  if (status === "EXPIRED" || status === "REVOKED") return "EXPIRED" as const;
  if (status === "INACTIVE") return "DISABLED" as const;
  return "PENDING" as const;
}

function extractInstagramIdentity(result: unknown) {
  const response = result as {
    data?: Record<string, unknown> & { data?: Record<string, unknown> };
  };
  const data = (response.data?.data ?? response.data ?? {}) as Record<
    string,
    unknown
  >;
  return {
    accountExternalId: typeof data.id === "string" ? data.id : undefined,
    accountName:
      typeof data.username === "string"
        ? data.username
        : typeof data.name === "string"
          ? data.name
          : undefined,
    metadata: {
      accountType:
        typeof data.account_type === "string" ? data.account_type : undefined,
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
    const { client, authConfigId } = createComposioClient("tiktok");
    const request = await client.connectedAccounts.link(
      toComposioUserId(input.workspaceId),
      authConfigId,
      { callbackUrl: input.callbackUrl, allowMultiple: false },
    );
    if (!request.redirectUrl) {
      throw new Error("Composio did not return a TikTok OAuth redirect URL.");
    }
    return { connectedAccountId: request.id, redirectUrl: request.redirectUrl };
  }

  async verifyTikTokConnection(input: {
    workspaceId: string;
    connectedAccountId: string;
  }) {
    const { client } = createComposioClient("tiktok");
    const account = await client.connectedAccounts.get(
      input.connectedAccountId,
    );
    if (account.toolkit.slug !== "tiktok") {
      return { status: "FAILED" as const };
    }
    const status = mapStatus(account.status);
    if (status !== "ACTIVE") return { status };
    return {
      status,
      metadata: { toolkit: "tiktok", connectionId: input.connectedAccountId },
    };
  }
}
