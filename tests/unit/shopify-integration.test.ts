import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({
  link: vi.fn(),
  get: vi.fn(),
  execute: vi.fn(),
}));
vi.mock("@composio/core", () => ({
  Composio: class {
    connectedAccounts = { link: mock.link, get: mock.get };
    tools = { execute: mock.execute };
  },
}));
import {
  startShopify,
  verifyShopify,
  shopifyProducts,
} from "@/lib/integrations/shopify";

describe("Shopify integration", () => {
  beforeEach(() => {
    vi.stubEnv("COMPOSIO_API_KEY", "test");
    vi.stubEnv("COMPOSIO_PROJECT_ID", "pr_GW3P1rEZe5xV");
    vi.stubEnv("COMPOSIO_SHOPIFY_AUTH_CONFIG_ID", "ac_shopify");
    vi.clearAllMocks();
  });
  afterEach(() => vi.unstubAllEnvs());
  it("binds connections to the workspace", async () => {
    mock.link.mockResolvedValue({
      id: "ca_1",
      redirectUrl: "https://connect.example",
    });
    await startShopify("workspace-a", "https://example.com/app/integrations");
    expect(mock.link).toHaveBeenCalledWith(
      "brandforge:workspace:workspace-a",
      "ac_shopify",
      expect.objectContaining({ allowMultiple: true }),
    );
  });
  it("rejects an unexpected auth configuration", async () => {
    mock.get.mockResolvedValue({
      status: "ACTIVE",
      toolkit: { slug: "shopify" },
      authConfig: { id: "wrong_config" },
    });
    await expect(verifyShopify("workspace-a", "ca_1")).rejects.toThrow();
    expect(mock.execute).not.toHaveBeenCalled();
  });
  it("lists products through the verified account", async () => {
    mock.get.mockResolvedValue({
      status: "ACTIVE",
      toolkit: { slug: "shopify" },
      authConfig: { id: "ac_shopify" },
      userId: "brandforge:workspace:workspace-a",
    });
    mock.execute.mockResolvedValue({
      successful: true,
      data: { products: [] },
    });
    await shopifyProducts("workspace-a", "ca_1");
    expect(mock.execute).toHaveBeenCalledWith(
      "SHOPIFY_GET_PRODUCTS_PAGINATED",
      expect.objectContaining({
        userId: "brandforge:workspace:workspace-a",
        connectedAccountId: "ca_1",
      }),
    );
  });
});

describe("product response", () => {
  it("extracts product titles and omits unrelated provider data", async () => {
    const { parseShopifyProducts } =
      await import("@/lib/integrations/shopify-product-parser");
    expect(
      parseShopifyProducts({
        data: {
          products: [{ id: 123, title: "Coffee", unrelated: "private" }],
        },
        metadata: "ignore",
      }),
    ).toEqual([{ id: "123", title: "Coffee" }]);
    expect(() => parseShopifyProducts({ data: { unknown: [] } })).toThrow();
  });
});
