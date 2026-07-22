import "server-only";
import { Composio } from "@composio/core";
import { getServerEnvironment } from "@/lib/config/env";
import { ProviderConfigurationError } from "@/lib/domain/errors";
import type { SocialConnectionService } from "@/lib/domain/services";

const INSTAGRAM_TOOL_VERSION = "20260721_00";

/**
 * A Composio entity represents one BrandForge workspace, never a person using
 * BrandForge. This prevents an Instagram connection made in one client
 * workspace from being available in another workspace owned by the same user.
 */
export function toComposioUserId(workspaceId: string) {
  return `brandforge:workspace:${workspaceId}`;
}

function createComposioClient() {
  const env = getServerEnvironment();
  if (!env.COMPOSIO_API_KEY || !env.COMPOSIO_INSTAGRAM_AUTH_CONFIG_ID) {
    throw new ProviderConfigurationError();
  }
  return {
    client: new Composio({ apiKey: env.COMPOSIO_API_KEY }),
    authConfigId: env.COMPOSIO_INSTAGRAM_AUTH_CONFIG_ID,
  };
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
    const { client, authConfigId } = createComposioClient();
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
    const { client } = createComposioClient();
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
}
