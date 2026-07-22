import { describe, expect, it } from "vitest";
import { buildStorageKey, sanitiseFileName } from "@/lib/storage/supabase";
import { assertSafeWebsiteUrl } from "@/lib/websites/safe-analyzer";

describe("storage keys", () => {
  it("builds provider-independent workspace paths", () =>
    expect(
      buildStorageKey({
        workspaceId: "w1",
        projectId: "p1",
        assetId: "a1",
        kind: "final",
        fileName: "unsafe name.PNG",
      }),
    ).toBe("workspaces/w1/projects/p1/final/a1.png"));
  it("keeps only a safe extension", () =>
    expect(sanitiseFileName("../../logo.PNG<script>")).toBe(".pngscri"));
});

describe("website URL security", () => {
  it("blocks localhost", async () =>
    await expect(assertSafeWebsiteUrl("http://localhost:3000")).rejects.toThrow(
      "Local network",
    ));
  it("blocks private IP ranges", async () =>
    await expect(
      assertSafeWebsiteUrl("http://169.254.169.254/latest/meta-data"),
    ).rejects.toThrow("not publicly reachable"));
  it("blocks non-http protocols", async () =>
    await expect(assertSafeWebsiteUrl("file:///etc/passwd")).rejects.toThrow(
      "Only public HTTP",
    ));
});
