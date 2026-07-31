import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  resolve(process.cwd(), "lib/email/resend.ts"),
  "utf8",
);

describe("transactional email design", () => {
  it("uses the BrandForge email system for account confirmation and password reset", () => {
    expect(source).toContain("function brandedEmail");
    expect(source).toContain('eyebrow: "Account confirmation"');
    expect(source).toContain('eyebrow: "Password reset"');
    expect(source).toContain("BrandForge<span");
  });

  it("provides an accessible action button, security guidance, and a fallback link", () => {
    expect(source).toContain('role="presentation"');
    expect(source).toContain("For your security, this link is personal to you.");
    expect(source).toContain("Button not working? Copy and paste this link");
    expect(source).toContain('background-color:#ff5c35');
  });
});
