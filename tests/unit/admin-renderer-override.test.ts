import { beforeEach, describe, expect, it, vi } from "vitest";

const getInternalTestWorkspaceForWorkspaceMock = vi.fn();
const maybeSingleMock = vi.fn();

vi.mock("@/lib/internal-testing/access", () => ({
  getInternalTestWorkspaceForWorkspace: (...args: unknown[]) =>
    getInternalTestWorkspaceForWorkspaceMock(...args),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: maybeSingleMock,
        }),
      }),
    }),
  }),
}));

import {
  getWorkspaceCreativeRendererOverride,
  parseCreativeRendererOverride,
} from "@/lib/internal-testing/renderer-override";

describe("admin creative renderer override", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("defaults to auto for missing or invalid override payloads", () => {
    expect(parseCreativeRendererOverride(null)).toEqual({ mode: "auto" });
    expect(parseCreativeRendererOverride("stored_layered")).toEqual({
      mode: "auto",
    });
    expect(
      parseCreativeRendererOverride({ mode: "unknown_renderer" }),
    ).toEqual({ mode: "auto" });
  });

  it("parses valid override modes and optional template/design IDs", () => {
    expect(
      parseCreativeRendererOverride({
        mode: "stored_layered",
        storedTemplateKey: "editorial-hero-card",
      }),
    ).toEqual({
      mode: "stored_layered",
      storedTemplateKey: "editorial-hero-card",
    });
    expect(
      parseCreativeRendererOverride({
        mode: "imejis",
        imejisDesignId: "dsn_123",
      }),
    ).toEqual({
      mode: "imejis",
      imejisDesignId: "dsn_123",
    });
  });

  it("always returns auto for external customer workspaces", async () => {
    getInternalTestWorkspaceForWorkspaceMock.mockResolvedValue(null);

    const result = await getWorkspaceCreativeRendererOverride("ws-customer-1");

    expect(result).toEqual({ mode: "auto" });
    expect(maybeSingleMock).not.toHaveBeenCalled();
  });

  it("returns auto when internal test workspace has publishing enabled", async () => {
    getInternalTestWorkspaceForWorkspaceMock.mockResolvedValue({
      id: "itw-1",
      workspace_id: "ws-1",
      status: "ACTIVE",
      billing_mode: "INTERNAL_TEST",
      publishing_disabled: false,
    });

    const result = await getWorkspaceCreativeRendererOverride("ws-1");

    expect(result).toEqual({ mode: "auto" });
    expect(maybeSingleMock).not.toHaveBeenCalled();
  });

  it("reads creativeRendererOverride from workspace_settings for internal test workspaces", async () => {
    getInternalTestWorkspaceForWorkspaceMock.mockResolvedValue({
      id: "itw-1",
      workspace_id: "ws-internal-1",
      status: "ACTIVE",
      billing_mode: "INTERNAL_TEST",
      publishing_disabled: true,
    });
    maybeSingleMock.mockResolvedValue({
      data: {
        slideshow_test_controls: {
          forcedPreference: "balanced",
          creativeRendererOverride: {
            mode: "playwright_html",
          },
        },
      },
      error: null,
    });

    const result = await getWorkspaceCreativeRendererOverride("ws-internal-1");

    expect(result).toEqual({ mode: "playwright_html" });
  });
});
