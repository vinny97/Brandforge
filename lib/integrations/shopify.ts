import "server-only";
import { Composio } from "@composio/core";
import {
  toComposioUserId,
  BRANDFORGE_COMPOSIO_PROJECT_ID,
} from "@/lib/social/composio";

export function shopifyClient() {
  const key = process.env.COMPOSIO_API_KEY;
  const authConfigId = process.env.COMPOSIO_SHOPIFY_AUTH_CONFIG_ID;
  if (
    !key ||
    !authConfigId ||
    process.env.COMPOSIO_PROJECT_ID !== BRANDFORGE_COMPOSIO_PROJECT_ID
  )
    throw new Error(
      "Shopify is not configured. An administrator must configure the Composio Shopify app.",
    );
  return { client: new Composio({ apiKey: key }), authConfigId };
}
export async function startShopify(workspaceId: string, callbackUrl: string) {
  const { client, authConfigId } = shopifyClient();
  const request = await client.connectedAccounts.link(
    toComposioUserId(workspaceId),
    authConfigId,
    { callbackUrl, allowMultiple: true },
  );
  if (!request.id || !request.redirectUrl)
    throw new Error("Shopify connection could not be started.");
  return request;
}
export async function verifyShopify(workspaceId: string, accountId: string) {
  const { client, authConfigId } = shopifyClient();
  const account = await client.connectedAccounts.get(accountId);
  if (
    account.toolkit.slug !== "shopify" ||
    account.status !== "ACTIVE" ||
    account.authConfig.id !== authConfigId
  )
    throw new Error("Shopify has not yet confirmed the connection.");
  // The account ID is stored server-side when the connection is initiated for this workspace.
  return account;
}
export async function shopifyProducts(workspaceId: string, accountId: string) {
  await verifyShopify(workspaceId, accountId);
  const { client } = shopifyClient();
  const result = await client.tools.execute("SHOPIFY_GET_PRODUCTS_PAGINATED", {
    userId: toComposioUserId(workspaceId),
    connectedAccountId: accountId,
    arguments: {},
  });
  if (result.successful === false)
    throw new Error(
      "Shopify product request failed. Check the store permissions.",
    );
  return result;
}
