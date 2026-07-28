import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const composio = readFileSync(new URL("../../lib/social/composio.ts", import.meta.url), "utf8");
const capabilities = readFileSync(new URL("../../lib/social/capabilities.ts", import.meta.url), "utf8");
describe("Facebook Campaign publisher", () => {
  it("uses the connected Facebook Page photo endpoint and enables its image capability", () => {
    expect(composio).toContain("publishFacebookPhoto");
    expect(composio).toContain("/photos");
    expect(composio).toContain('createComposioClient("facebook")');
    expect(capabilities).toContain("FACEBOOK: { IMAGE: staticImageCapability }");
  });
});
