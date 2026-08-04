import { describe, expect, it } from "vitest";

import { tiktokStatusFromProviderResponse } from "@/lib/social/tiktok-publisher";
import { connectionUsesZernio } from "@/lib/social/zernio";

describe("Zernio TikTok helpers", () => {
  it("detects zernio connections from metadata", () => {
    expect(connectionUsesZernio({ integration: "zernio" })).toBe(true);
    expect(connectionUsesZernio({ integration: "composio" })).toBe(false);
    expect(connectionUsesZernio({})).toBe(false);
    expect(connectionUsesZernio(null)).toBe(false);
  });

  it("maps Zernio and Composio publish statuses", () => {
    expect(
      tiktokStatusFromProviderResponse({ status: "published" }),
    ).toBe("PUBLISHED");
    expect(
      tiktokStatusFromProviderResponse({ status: "publishing" }),
    ).toBe("PUBLISHING");
    expect(
      tiktokStatusFromProviderResponse({ status: "failed", error: "x" }),
    ).toBe("FAILED");
    expect(
      tiktokStatusFromProviderResponse({ publish_status: "PUBLISH_COMPLETE" }),
    ).toBe("PUBLISHED");
  });
});
