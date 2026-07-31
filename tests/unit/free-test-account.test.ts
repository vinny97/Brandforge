import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { canUseFreeTestAccount } from "@/lib/config/features";

afterEach(() => vi.unstubAllEnvs());

describe("free test account activation", () => {
  it("is server-gated, allowlisted, and activates only the existing FREE entitlement", () => {
    const source = readFileSync(resolve(process.cwd(), "app/actions/free-test-account.ts"), "utf8");
    expect(source).toContain("canUseFreeTestAccount(user.email)");
    expect(source).toContain('plan: "FREE"');
    expect(source).toContain('status: "active"');
  });

  it("requires both the feature flag and an explicit email allowlist", () => {
    vi.stubEnv("FEATURE_FREE_TEST_ACCOUNT", "true");
    vi.stubEnv("FREE_TEST_ACCOUNT_ALLOWED_EMAILS", "tester@example.com");
    expect(canUseFreeTestAccount("tester@example.com")).toBe(true);
    expect(canUseFreeTestAccount("someone@example.com")).toBe(false);

    vi.stubEnv("FEATURE_FREE_TEST_ACCOUNT", "false");
    expect(canUseFreeTestAccount("tester@example.com")).toBe(false);
  });
});
